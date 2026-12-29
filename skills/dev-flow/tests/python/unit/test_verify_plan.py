#!/usr/bin/env python3
# test_verify_plan.py - Behavior tests for the read-only Plan document validator
#
# Scenarios:
#   1. Valid wopal-plan/v1 samples pass (proposal / issue sources, tasks, zero tasks)
#   2. Header metadata contract: missing title, legacy/unsupported format,
#      duplicate known fields, project mismatch, source rules
#   3. Task contract: duplicate ids, duplicate Done markers, fenced code skipped
#   4. Document quality residue (HTML comment, author placeholder) and path scope
#   5. The real command entry point handles supported flags and usage errors

import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from support.bootstrap import ensure_scripts_path

SCRIPTS_DIR = ensure_scripts_path()
VERIFY_PLAN = Path(SCRIPTS_DIR) / "verify-plan.py"

sys.path.insert(0, SCRIPTS_DIR)
from plan_document import (  # noqa: E402
    PlanDocumentError,
    check_review_fields,
    parse_plan_document,
    validate_plan_file,
)


def _plan_file(root: Path, project_dir: str, name: str, content: str, done: bool = False) -> Path:
    directory = root / ".wopal-space" / "plans" / project_dir
    if done:
        directory = directory / "done"
    directory.mkdir(parents=True, exist_ok=True)
    path = directory / f"{name}.md"
    if isinstance(content, bytes):
        path.write_bytes(content)
    else:
        path.write_text(content, encoding="utf-8")
    return path


def _sample(project_id: str = "projects/app",
            source: str = "proposal:projects/app:2026-12-01-app-impl",
            extra: str = "", tasks: str = "", header: str | None = None) -> str:
    if header is None:
        header = (
            "# Demo Plan\n\n"
            "- **Format**: wopal-plan/v1\n"
            f"- **Project ID**: {project_id}\n"
            f"- **Source**: {source}\n"
            "- **Design Source**: projects/app/docs/DESIGN.md\n"
        )
    return header + extra + "\n## Implementation\n\n" + tasks


class _TempPlanCase(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def run_cli(self, path: Path, *options: str) -> subprocess.CompletedProcess:
        return subprocess.run(
            [sys.executable, str(VERIFY_PLAN), str(path), *options],
            capture_output=True, text=True,
        )

    def validate(self, path: Path, expected_project: str | None = None,
                 require_review_fields: bool = False) -> dict:
        return validate_plan_file(path, expected_project, require_review_fields)

    def assert_plan_error(self, path: Path, code: str,
                          expected_project: str | None = None,
                          require_review_fields: bool = False) -> PlanDocumentError:
        with self.assertRaises(PlanDocumentError) as error:
            self.validate(path, expected_project, require_review_fields)
        self.assertEqual(error.exception.code, code, error.exception.message)
        return error.exception


class TestValidPlans(_TempPlanCase):
    def test_proposal_source_preserves_task_order_and_progress(self):
        path = _plan_file(
            self.tmp, "app", "feat-demo",
            _sample(tasks="### Task 1: First step\n- [x] Done\n\n### Task 2: Second step\n- [ ] Done\n"),
        )
        expected_tasks = [
            {"id": "1", "title": "First step", "completed": True},
            {"id": "2", "title": "Second step", "completed": False},
        ]
        self.assertEqual(parse_plan_document(path.read_text(), "projects/app")["tasks"], expected_tasks)
        parsed = self.validate(path)
        self.assertEqual(parsed, {
            "title": "Demo Plan",
            "projectId": "projects/app",
            "source": "proposal:projects/app:2026-12-01-app-impl",
            "designSource": "projects/app/docs/DESIGN.md",
            "tasks": expected_tasks,
            "taskSummary": {"total": 2, "completed": 1},
        })

    def test_zero_tasks_and_archived_location_pass(self):
        path = _plan_file(self.tmp, "app", "feat-zero", _sample(), done=True)
        parsed = self.validate(path, "projects/app")
        self.assertEqual(parsed["tasks"], [])
        self.assertEqual(parsed["taskSummary"], {"total": 0, "completed": 0})

    def test_nested_project_directory_derives_full_project_id(self):
        content = _sample(
            project_id="projects/group/app",
            source="proposal:projects/group/app:2026-12-01-app-impl",
        )
        directory = self.tmp / ".wopal-space" / "plans" / "group" / "app"
        directory.mkdir(parents=True, exist_ok=True)
        path = directory / "feat-nested.md"
        path.write_text(content, encoding="utf-8")
        parsed = self.validate(path)
        self.assertEqual(parsed["title"], "Demo Plan")
        self.assertEqual(parsed["projectId"], "projects/group/app")
        self.assertEqual(parsed["source"], "proposal:projects/group/app:2026-12-01-app-impl")
        self.assertEqual(parsed["tasks"], [])

    def test_issue_source_for_project_passes(self):
        content = _sample(project_id="projects/app", source="issue:github.com/org/app#12")
        path = _plan_file(self.tmp, "app", "feat-issue", content)
        self.assertEqual(self.validate(path)["source"], "issue:github.com/org/app#12")

    def test_ontology_proposal_source_passes(self):
        content = _sample(project_id=".wopal", source="proposal:.wopal:2026-12-01-refactor-dev-flow")
        path = _plan_file(self.tmp, ".wopal", "refactor-dev-flow", content)
        parsed = self.validate(path)
        self.assertEqual(parsed["projectId"], ".wopal")
        self.assertEqual(parsed["source"], "proposal:.wopal:2026-12-01-refactor-dev-flow")

    def test_fenced_code_block_pseudo_markers_are_ignored(self):
        tasks = (
            "```markdown\n"
            "### Task 9: Fake\n"
            "- [x] Done\n"
            "- **Format**: other\n"
            "```\n\n"
            "### Task 1: Real\n"
            "- [x] Done\n"
        )
        path = _plan_file(self.tmp, "app", "feat-fenced", _sample(tasks=tasks))
        parsed = self.validate(path)
        self.assertEqual(parsed["tasks"], [{"id": "1", "title": "Real", "completed": True}])
        self.assertEqual(parsed["taskSummary"], {"total": 1, "completed": 1})


class TestParserUnicodeParity(_TempPlanCase):
    def assert_parse_rejected(self, content: str, *, code: str = "PLAN_FORMAT_INVALID",
                               project_id: str = "projects/app") -> None:
        with self.assertRaises(PlanDocumentError) as error:
            parse_plan_document(content, project_id)
        self.assertEqual(error.exception.code, code, error.exception.message)

    def test_unicode_digit_sources_rejected(self):
        cases = [
            "proposal:projects/app:٢٠٢٦-١٢-٠١-app-impl",
            "issue:github.com/org/app#١",
            "issue:github.com/org/﻿app#1",
        ]
        for source in cases:
            with self.subTest(source=source):
                self.assert_parse_rejected(_sample(source=source))

    def test_js_whitespace_and_dot_task_semantics(self):
        cases = [
            ("u2028-in-task-title", "### Task 1: A\u2028B\n- [x] Done\n", []),
            ("feff-after-task-colon", "### Task 1:\ufeffTitle\n- [x] Done\n",
             [{"id": "1", "title": "Title", "completed": True}]),
            ("fs-after-task-colon", "### Task 1:\x1cTitle\n- [x] Done\n", []),
            ("feff-before-closing-fence",
             "```\n### Task 9: Fake\n- [x] Done\n\ufeff```\n### Task 1: Real\n- [x] Done\n",
             [{"id": "1", "title": "Real", "completed": True}]),
            ("fs-before-closing-fence",
             "```\n### Task 9: Fake\n- [x] Done\n\x1c```\n### Task 1: Real\n- [x] Done\n",
             []),
        ]
        for name, tasks, expected in cases:
            with self.subTest(name=name):
                self.assertEqual(parse_plan_document(_sample(tasks=tasks), "projects/app")["tasks"], expected)

    def test_js_whitespace_around_metadata_value(self):
        header = (
            "# Demo Plan\n\n"
            "- **Format**:\ufeffwopal-plan/v1\n"
            "- **Project ID**: projects/app\n"
            "- **Source**: proposal:projects/app:2026-12-01-app-impl\n"
            "- **Design Source**: projects/app/docs/DESIGN.md\n"
        )
        self.assertEqual(parse_plan_document(_sample(header=header), "projects/app")["projectId"], "projects/app")

    def test_line_terminator_in_title_is_not_title(self):
        cases = [
            ("carriage-return", _sample().replace("# Demo Plan", "# A\rB")),
            ("file-separator", _sample().replace("# Demo Plan", "#\x1cDemo Plan")),
        ]
        for name, content in cases:
            with self.subTest(name=name):
                self.assert_parse_rejected(content)

    def test_invalid_utf8_is_replaced_not_traceback(self):
        content = (_sample(tasks="### Task 1: First\n- [x] Done\n").encode("utf-8")
                   + b"\xff\xfe\n")
        path = _plan_file(self.tmp, "app", "feat-utf8", content)
        parsed = self.validate(path)
        self.assertEqual(parsed["title"], "Demo Plan")
        self.assertEqual(parsed["tasks"], [{"id": "1", "title": "First", "completed": True}])


class TestInvalidMetadata(_TempPlanCase):
    def assert_rejected(self, content: str, code: str, name: str = "feat-bad",
                        project_dir: str = "app"):
        path = _plan_file(self.tmp, project_dir, name, content)
        self.assert_plan_error(path, code)

    def test_missing_title_rejected(self):
        self.assert_rejected(
            "- **Format**: wopal-plan/v1\n- **Project ID**: projects/app\n"
            "- **Source**: proposal:projects/app:2026-12-01-app-impl\n",
            "PLAN_FORMAT_INVALID",
        )

    def test_missing_format_is_legacy_unsupported(self):
        content = _sample(header=(
            "# Legacy Plan\n\n"
            "- **Project ID**: projects/app\n"
            "- **Source**: proposal:projects/app:2026-12-01-app-impl\n"
        ))
        self.assert_rejected(content, "PLAN_LEGACY_FORMAT_UNSUPPORTED")

    def test_unknown_format_is_unsupported(self):
        content = _sample(header=(
            "# Plan\n\n"
            "- **Format**: wopal-plan/v2\n"
            "- **Project ID**: projects/app\n"
            "- **Source**: proposal:projects/app:2026-12-01-app-impl\n"
        ))
        self.assert_rejected(content, "PLAN_FORMAT_UNSUPPORTED")

    def test_duplicate_known_fields_rejected(self):
        for key, value in [
            ("Format", "wopal-plan/v1"),
            ("Project ID", "projects/app"),
            ("Source", "proposal:projects/app:2026-12-01-app-impl"),
            ("Design Source", "projects/app/docs/DESIGN.md"),
        ]:
            with self.subTest(key=key):
                self.assert_rejected(_sample(extra=f"- **{key}**: {value}\n"), "PLAN_FORMAT_INVALID")

    def test_project_id_mismatch_rejected(self):
        self.assert_rejected(_sample(project_id="projects/other"), "PLAN_FORMAT_INVALID")

    def test_cross_project_proposal_source_rejected(self):
        self.assert_rejected(
            _sample(source="proposal:projects/other:2026-12-01-app-impl"),
            "PLAN_FORMAT_INVALID",
        )

    def test_ontology_issue_source_rejected(self):
        content = _sample(project_id=".wopal", source="issue:github.com/org/app#3")
        self.assert_rejected(content, "PLAN_FORMAT_INVALID", project_dir=".wopal")

    def test_product_and_request_sources_rejected(self):
        for source in ["proposal:product:2026-12-01-app-impl", "request:abc-123",
                       "issue:github.com/org/app#0"]:
            with self.subTest(source=source):
                self.assert_rejected(_sample(source=source), "PLAN_FORMAT_INVALID")


class TestInvalidTaskContract(_TempPlanCase):
    def assert_rejected(self, tasks: str, code: str):
        self.assert_plan_error(
            _plan_file(self.tmp, "app", "feat-task", _sample(tasks=tasks)), code
        )

    def test_duplicate_task_id_rejected(self):
        self.assert_rejected("### Task A: One\n- [ ] Done\n\n### Task A: Two\n", "PLAN_FORMAT_INVALID")

    def test_duplicate_done_marker_rejected(self):
        self.assert_rejected("### Task 1: One\n- [ ] Done\n- [x] Done\n", "PLAN_FORMAT_INVALID")

    def test_non_matching_task_header_is_not_a_task(self):
        path = _plan_file(self.tmp, "app", "feat-task", _sample(tasks="### Task -bad: x\n- [x] Done\n"))
        self.assertEqual(self.validate(path)["tasks"], [])


class TestDocumentQuality(_TempPlanCase):
    def assert_document_error(self, path: Path, reason: str) -> None:
        with self.assertRaises(PlanDocumentError) as error:
            self.validate(path)
        self.assertEqual(error.exception.code, "PLAN_DOCUMENT_INVALID")
        self.assertIn(reason, error.exception.message)

    def test_html_comment_rejected(self):
        path = _plan_file(self.tmp, "app", "feat-doc", _sample(extra="<!-- author guidance -->\n"))
        self.assert_document_error(path, "HTML comment")

    def test_author_placeholder_rejected(self):
        path = _plan_file(self.tmp, "app", "feat-doc", _sample(extra="<Describe the Plan goal in one sentence.>\n"))
        self.assert_document_error(path, "author placeholder")

    def test_technical_metavariable_allowed(self):
        path = _plan_file(self.tmp, "app", "feat-doc", _sample(extra="Use `<name>` as protocol metavariable.\n"))
        self.assertEqual(self.validate(path)["designSource"], "projects/app/docs/DESIGN.md")

    def test_invalid_plan_filename_rejected(self):
        path = _plan_file(self.tmp, "app", "Bad_Name", _sample())
        self.assert_plan_error(path, "PLAN_SCOPE_INVALID")

    def test_path_outside_plan_layout_rejected(self):
        loose = self.tmp / "loose.md"
        loose.write_text(_sample(), encoding="utf-8")
        self.assert_plan_error(loose, "PLAN_SCOPE_INVALID")

    def test_current_template_author_placeholders_rejected(self):
        placeholders = [
            "<One-sentence implementation goal for this project.>",
            "<Context the reviewer and implementer need>",
            "<Cross-Task constraints, or N/A>",
            "<verification item and pass standard>",
            "<task title>",
            "<authorized target clause>",
            "<observable outcome in plain language>",
            "<important failure or boundary outcome>",
            "<optional task-local contract>",
            "<optional hard implementation limits>",
            "<real command(s) or clear pass standard>",
            "<paths>",
        ]
        for placeholder in placeholders:
            with self.subTest(placeholder=placeholder):
                content = _sample(extra=placeholder + "\n")
                path = _plan_file(self.tmp, "app", "feat-placeholder", content)
                self.assert_document_error(path, "author placeholder")

    def test_current_template_brace_placeholders_rejected(self):
        cases = {
            "title": _sample().replace("# Demo Plan", "# {plan_name}"),
            "project": _sample(extra="Context for {project_id}.\n"),
            "source": _sample(extra="Source is {source_locator}.\n"),
            "design": _sample(extra="Design is {design_source}.\n"),
        }
        for name, content in cases.items():
            with self.subTest(name=name):
                path = _plan_file(self.tmp, "app", "feat-brace", content)
                self.assert_document_error(path, "template placeholder")

    def test_template_residue_inside_fenced_block_allowed(self):
        fenced = (
            "```markdown\n"
            "<!-- author guidance -->\n"
            "<task title>\n"
            "# {plan_name}\n"
            "```\n"
        )
        path = _plan_file(self.tmp, "app", "feat-fenced-residue", _sample(extra=fenced))
        self.assertEqual(self.validate(path)["title"], "Demo Plan")


class TestPathScope(_TempPlanCase):
    def test_symlink_outside_scope_reports_path_escape(self):
        outside = self.tmp / "outside.md"
        outside.write_text(_sample(), encoding="utf-8")
        directory = self.tmp / ".wopal-space" / "plans" / "app"
        directory.mkdir(parents=True, exist_ok=True)
        link = directory / "feat-link.md"
        link.symlink_to(outside)
        self.assert_plan_error(link, "PLAN_PATH_ESCAPE")

    def test_symlink_directory_outside_scope_reports_path_escape(self):
        outside = self.tmp / "plans-outside"
        outside.mkdir()
        (outside / "feat-dir.md").write_text(_sample(), encoding="utf-8")
        base = self.tmp / ".wopal-space" / "plans"
        base.mkdir(parents=True, exist_ok=True)
        (base / "evil").symlink_to(outside)
        self.assert_plan_error(base / "evil" / "feat-dir.md", "PLAN_PATH_ESCAPE")

    def test_symlink_does_not_hide_illegal_plan_name(self):
        directory = self.tmp / ".wopal-space" / "plans" / "app"
        directory.mkdir(parents=True, exist_ok=True)
        target = directory / "feat-valid.md"
        target.write_text(_sample(), encoding="utf-8")
        link = directory / "Bad_Name.md"
        link.symlink_to(target)
        self.assert_plan_error(link, "PLAN_SCOPE_INVALID")

    def test_dangling_symlink_reports_path_escape(self):
        directory = self.tmp / ".wopal-space" / "plans" / "app"
        directory.mkdir(parents=True, exist_ok=True)
        link = directory / "feat-dangling.md"
        link.symlink_to(self.tmp / "missing-target.md")
        self.assert_plan_error(link, "PLAN_PATH_ESCAPE")

    def test_symlink_to_other_project_reports_path_escape(self):
        other = _plan_file(self.tmp, "other", "feat-origin", _sample(project_id="projects/other",
                          source="proposal:projects/other:2026-12-01-app-impl"))
        directory = self.tmp / ".wopal-space" / "plans" / "app"
        directory.mkdir(parents=True, exist_ok=True)
        link = directory / "feat-alias.md"
        link.symlink_to(other)
        self.assert_plan_error(link, "PLAN_PATH_ESCAPE")

    def test_project_named_done_active_plan_passes(self):
        path = _plan_file(self.tmp, "done", "feat-done",
                          _sample(project_id="projects/done",
                                  source="proposal:projects/done:2026-12-01-done-impl"))
        parsed = self.validate(path)
        self.assertEqual(parsed["projectId"], "projects/done")
        self.assertEqual(parsed["source"], "proposal:projects/done:2026-12-01-done-impl")

    def test_nested_project_with_done_segment_passes(self):
        directory = self.tmp / ".wopal-space" / "plans" / "group" / "done" / "app"
        directory.mkdir(parents=True, exist_ok=True)
        path = directory / "feat-nested.md"
        path.write_text(_sample(
            project_id="projects/group/done/app",
            source="proposal:projects/group/done/app:2026-12-01-app-impl",
        ), encoding="utf-8")
        parsed = self.validate(path)
        self.assertEqual(parsed["projectId"], "projects/group/done/app")
        self.assertEqual(parsed["source"], "proposal:projects/group/done/app:2026-12-01-app-impl")

    def test_active_project_ending_in_done_is_not_forced_to_parent(self):
        path = _plan_file(self.tmp, "foo/done", "feat-active",
                          _sample(project_id="projects/foo/done",
                                  source="proposal:projects/foo/done:2026-12-01-foo-impl"))
        parsed = self.validate(path, "projects/foo/done")
        self.assertEqual(parsed["projectId"], "projects/foo/done")
        self.assertEqual(parsed["source"], "proposal:projects/foo/done:2026-12-01-foo-impl")

    def test_scope_is_resolved_before_reading(self):
        outside = self.tmp / "outside.md"
        outside.write_text(_sample(), encoding="utf-8")
        path = _plan_file(self.tmp, "app", "feat-outside", _sample())
        path.unlink()
        path.symlink_to(outside)
        with patch.object(Path, "read_bytes", side_effect=AssertionError("out-of-scope read")):
            with self.assertRaises(PlanDocumentError) as error:
                validate_plan_file(path)
        self.assertEqual(error.exception.code, "PLAN_PATH_ESCAPE")

    def test_ambiguous_scope_requires_independent_project(self):
        content = _sample(project_id="projects/app/done", source="issue:github.com/org/app#12")
        path = _plan_file(self.tmp, "app", "feat-ambiguous", content, done=True)
        error = self.assert_plan_error(path, "PLAN_FORMAT_INVALID", "projects/app")
        self.assertIn("Invalid plan identity or source", error.message)

    def test_archived_plan_validates_the_explicitly_selected_project(self):
        path = _plan_file(self.tmp, "app", "feat-archived",
                          _sample(project_id="projects/app"), done=True)
        self.assertEqual(self.validate(path, "projects/app")["projectId"], "projects/app")
        self.assert_plan_error(path, "PLAN_FORMAT_INVALID", "projects/app/done")

    def test_default_entry_leaves_no_files(self):
        path = _plan_file(self.tmp, "app", "feat-read-only", _sample())
        runtime = self.tmp / "runtime"
        runtime.mkdir()
        for source in (VERIFY_PLAN, VERIFY_PLAN.with_name("plan_document.py")):
            shutil.copyfile(source, runtime / source.name)
        env = dict(os.environ)
        for key in ("PYTHONDONTWRITEBYTECODE", "PYTHONPYCACHEPREFIX"):
            env.pop(key, None)
        before = sorted(self.tmp.rglob("*"))
        result = subprocess.run([sys.executable, str(runtime / VERIFY_PLAN.name), str(path)],
                                env=env, capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn("Plan valid", result.stdout)
        self.assertEqual(sorted(self.tmp.rglob("*")), before)

    def test_ontology_nested_directory_rejected(self):
        directory = self.tmp / ".wopal-space" / "plans" / ".wopal" / "nested"
        directory.mkdir(parents=True, exist_ok=True)
        path = directory / "feat-bad.md"
        path.write_text(_sample(project_id=".wopal",
                                source="proposal:.wopal:2026-12-01-refactor-dev-flow"),
                        encoding="utf-8")
        self.assert_plan_error(path, "PLAN_SCOPE_INVALID")


class TestReviewFields(_TempPlanCase):
    """Header Review/Verification fields and stage/detail consistency."""

    def _header(self, status: str | None = "proposed", review: str | None = None,
                verification: str | None = None) -> str:
        lines = [
            "# Demo Plan",
            "",
            "- **Format**: wopal-plan/v1",
            "- **Project ID**: projects/app",
            "- **Source**: proposal:projects/app:2026-12-01-app-impl",
            "- **Design Source**: projects/app/docs/DESIGN.md",
        ]
        if status is not None:
            lines.append(f"- **Status**: {status}")
        if review is not None:
            lines.append(f"- **Review**: {review}")
        if verification is not None:
            lines.append(f"- **Verification**: {verification}")
        return "\n".join(lines) + "\n"

    def _write(self, header: str, body: str = "", name: str = "feat-review") -> Path:
        return _plan_file(self.tmp, "app", name, _sample(header=header, extra=body))

    def assert_rejected(self, path: Path, expected_project: str | None = None,
                        require_review_fields: bool = False) -> str:
        error = self.assert_plan_error(path, "PLAN_DOCUMENT_INVALID",
                                       expected_project, require_review_fields)
        return error.message

    def test_new_template_plan_without_review_passes_strict(self):
        path = self._write(self._header("proposed", None, "PENDING"))
        self.validate(path, require_review_fields=True)

    def test_strict_rejects_review_pending_and_skipped_while_default_tolerates_legacy(self):
        for value in ("PENDING", "SKIPPED — 2026-12-16"):
            with self.subTest(value=value):
                path = self._write(self._header("proposed", value, "PENDING"))
                self.validate(path)
                self.assert_rejected(path, require_review_fields=True)

    def test_legacy_plan_passes_default_but_fails_strict(self):
        path = self._write(self._header(None, None, None))
        self.validate(path)
        self.assert_plan_error(path, "PLAN_DOCUMENT_INVALID", require_review_fields=True)

    def test_existing_invalid_field_fails_even_without_strict(self):
        path = self._write(self._header("proposed", None, "maybe"))
        self.assert_rejected(path)

    def test_duplicate_review_field_rejected(self):
        header = self._header("proposed", "PASS — 2026-12-16", "PENDING") + "- **Review**: PASS — 2026-12-17\n"
        self.assert_rejected(self._write(header))

    def test_invalid_status_value_rejected(self):
        path = self._write(self._header("reviewing", None, "PENDING"))
        self.assert_rejected(path)
        message = self.assert_rejected(path, require_review_fields=True)
        self.assertIn("Invalid 'Status' value 'reviewing'", message)

    def test_strict_requires_status(self):
        path = self._write(self._header(None, None, "PENDING"))
        self.validate(path)
        self.assert_plan_error(path, "PLAN_DOCUMENT_INVALID", require_review_fields=True)

    def test_bad_date_and_case_rejected(self):
        for value in ("PASS — 2026-02-31", "pass — 2026-12-16", "PASS — 2026-12-16 extra",
                      "PASS"):
            with self.subTest(value=value):
                content = _sample(header=self._header("proposed", value, "PENDING"))
                self.assertIn("Invalid 'Review' value", "\n".join(check_review_fields(content)))

    def test_legacy_skipped_mismatched_detail_rejected(self):
        detail = "\n## Review\n\n- **Verdict**: PASS\n"
        path = self._write(self._header("proposed", "SKIPPED — 2026-12-16", "PENDING"), detail)
        self.assert_rejected(path)
        path = self._write(self._header("proposed", "SKIPPED — 2026-12-16", "PENDING"))
        self.validate(path)

    def test_proposed_review_detail_and_pass_preservation(self):
        detail = "\n## Review\n\n- **Verdict**: PASS\n"
        path = self._write(self._header("proposed", "PASS — 2026-12-16", "PENDING"), detail)
        self.validate(path, require_review_fields=True)
        # PASS without detail passes (e.g., returned from approved).
        path = self._write(self._header("proposed", "PASS — 2026-12-16", "PENDING"))
        self.validate(path, require_review_fields=True)
        # Unresolved REVISE/BLOCK requires retained detail.
        path = self._write(self._header("proposed", "REVISE — 2026-12-16", "PENDING"))
        self.assert_rejected(path)
        # Mismatched header vs detail fails.
        detail = "\n## Review\n\n- **Verdict**: REVISE\n"
        path = self._write(self._header("proposed", "PASS — 2026-12-16", "PENDING"), detail)
        self.assert_rejected(path)
        # Detail without Review header fails under strict mode.
        detail = "\n## Review\n\n- **Verdict**: PASS\n"
        path = self._write(self._header("proposed", None, "PENDING"), detail)
        self.assert_rejected(path, require_review_fields=True)

    def test_proposed_verification_must_be_pending(self):
        path = self._write(self._header("proposed", None, "PASS — 2026-12-16"))
        self.assert_rejected(path)

    def test_approved_allows_omitted_review_and_temporary_review_section(self):
        # Approved directly without pre-work review passes strict.
        path = self._write(self._header("approved", None, "PENDING"))
        self.validate(path, require_review_fields=True)
        detail = ("\n## Review\n\n- **Verdict**: PASS\n"
                  "\n## Review and Verification\n\n- **Verdict**: PASS\n")
        path = self._write(self._header("approved", "PASS — 2026-12-16", "PASS — 2026-12-16"), detail)
        self.validate(path)
        # Both sections must remain unique and stage-ordered.
        path = self._write(self._header("approved", "PASS — 2026-12-16", "PASS — 2026-12-16"),
                           "\n## Review and Verification\n\n- **Verdict**: PASS\n"
                           "\n## Review\n\n- **Verdict**: PASS\n")
        message = self.assert_rejected(path)
        self.assertIn("'## Review' must precede '## Review and Verification'", message)
        path = self._write(self._header("approved", "PASS — 2026-12-16", "PASS — 2026-12-16"),
                           "\n## Review\n\n- **Verdict**: PASS\n"
                           "\n## Review\n\n- **Verdict**: PASS\n")
        self.assert_rejected(path)

    def test_approved_verification_verdict_requires_matching_detail(self):
        path = self._write(self._header("approved", "PASS — 2026-12-16", "PASS — 2026-12-16"))
        self.assert_rejected(path)
        detail = "\n## Review and Verification\n\n- **Verdict**: REVISE\n"
        path = self._write(self._header("approved", "PASS — 2026-12-16", "PASS — 2026-12-16"), detail)
        self.assert_rejected(path)
        detail = "\n## Review and Verification\n\n- **Verdict**: PASS\n"
        path = self._write(self._header("approved", "PASS — 2026-12-16", "PASS — 2026-12-16"), detail)
        self.validate(path)

    def test_approved_verification_cannot_be_skipped(self):
        path = self._write(self._header("approved", None, "SKIPPED — 2026-12-16"))
        message = self.assert_rejected(path)
        self.assertIn("Invalid 'Verification' value 'SKIPPED — 2026-12-16'", message)
        detail = "\n## Review and Verification\n\n- **Verdict**: PASS\n"
        path = self._write(self._header("approved", None, "SKIPPED — 2026-12-16"), detail)
        self.assert_rejected(path)

    def test_done_requires_implementation_review_allows_omitted_review_and_legacy_skip(self):
        # New format: omitted Review + PASS Verification passes strict.
        path = _plan_file(self.tmp, "app", "feat-done-no-review", _sample(
            header=self._header("done", None, "PASS — 2026-12-16")), done=True)
        self.validate(path, "projects/app", True)
        # Legacy done Plan with Review: SKIPPED passes default scan, fails strict.
        path = _plan_file(self.tmp, "app", "feat-done-legacy-skip", _sample(
            header=self._header("done", "SKIPPED — 2026-12-16", "PASS — 2026-12-16")), done=True)
        self.validate(path, "projects/app", False)
        self.assert_rejected(path, "projects/app", True)
        # Verification: SKIPPED always fails.
        path = _plan_file(self.tmp, "app", "feat-done-bad-verification", _sample(
            header=self._header("done", None, "SKIPPED — 2026-12-16")), done=True)
        self.assert_rejected(path, "projects/app", False)

    def test_warning_disposition_finalizes_review_as_pass(self):
        path = self._write(self._header("approved", "PASS — 2026-12-16", "REVISE — 2026-12-16"),
                           "\n## Review and Verification\n\n- **Verdict**: REVISE\n")
        self.validate(path)
        path = _plan_file(self.tmp, "app", "feat-done-warning", _sample(
            header=self._header("done", "PASS — 2026-12-16", "PASS — 2026-12-17")), done=True)
        self.validate(path, "projects/app")

    def test_done_forbids_details_and_pending_verification(self):
        path = _plan_file(self.tmp, "app", "feat-done", _sample(
            header=self._header("done", "PASS — 2026-12-16", "PASS — 2026-12-16")), done=True)
        self.validate(path, "projects/app")
        # Final implementation review details may remain in archived done Plans.
        path = _plan_file(self.tmp, "app", "feat-done-keep-verification", _sample(
            header=self._header("done", "PASS — 2026-12-16", "PASS — 2026-12-16"),
            extra="\n## Review and Verification\n\n- **Verdict**: PASS\n"), done=True)
        self.validate(path, "projects/app", True)
        # Mismatched or unresolved Verification details are still rejected on done.
        path = _plan_file(self.tmp, "app", "feat-done-bad-verification-detail", _sample(
            header=self._header("done", "PASS — 2026-12-16", "PASS — 2026-12-16"),
            extra="\n## Review and Verification\n\n- **Verdict**: REVISE\n"), done=True)
        self.assert_rejected(path, "projects/app", True)
        path = _plan_file(self.tmp, "app", "feat-done-pending", _sample(
            header=self._header("done", "PASS — 2026-12-16", "PENDING")), done=True)
        self.assert_rejected(path, "projects/app")
        path = _plan_file(self.tmp, "app", "feat-done-detail", _sample(
            header=self._header("done", "PASS — 2026-12-16", "PASS — 2026-12-16"),
            extra="\n## Review\n\n- **Verdict**: PASS\n"), done=True)
        self.assert_rejected(path, "projects/app")

    def test_done_rejects_unresolved_block_or_revise_verdicts(self):
        for field, verdict in (("Review", "BLOCK"), ("Review", "REVISE"),
                               ("Verification", "BLOCK"), ("Verification", "REVISE")):
            with self.subTest(field=field, verdict=verdict):
                review = "PASS — 2026-12-16"
                verification = "PASS — 2026-12-16"
                if field == "Review":
                    review = f"{verdict} — 2026-12-16"
                else:
                    verification = f"{verdict} — 2026-12-16"
                path = _plan_file(
                    self.tmp, "app", f"feat-done-{field.lower()}-{verdict.lower()}",
                    _sample(header=self._header("done", review, verification)), done=True)
                message = self.assert_rejected(path, "projects/app")
                self.assertIn(f"{field} cannot be '{verdict}' once Status is done", message)

    def test_approved_review_block_without_detail_is_rejected(self):
        path = self._write(self._header("approved", "BLOCK — 2026-12-16", "PENDING"))
        self.assert_rejected(path)
        detail = "\n## Review\n\n- **Verdict**: BLOCK\n\nRemaining defect.\n"
        path = self._write(
            self._header("approved", "BLOCK — 2026-12-16", "PENDING"), detail)
        self.validate(path)

    def test_ambiguous_or_repeated_verdict_lines_are_rejected(self):
        header = self._header("approved", "PASS — 2026-12-16", "PASS — 2026-12-16")
        for name, detail in (
            ("multi", "\n## Review and Verification\n\n- **Verdict**: PASS / BLOCK\n"),
            ("extra", "\n## Review and Verification\n\n- **Verdict**: PASS extra\n"),
            ("twice", "\n## Review and Verification\n\n- **Verdict**: PASS\n"
                       "- **Verdict**: BLOCK\n"),
        ):
            with self.subTest(name=name):
                self.assert_rejected(self._write(header, detail, name=f"feat-{name}"))

    def test_partial_scope_does_not_relax_verification_checks(self):
        detail = ("\n## Review and Verification\n\n- **Verdict**: PASS\n"
                  "- **Scope**: partial — first stage\n")
        path = self._write(
            self._header("approved", "PASS — 2026-12-16", "PENDING"), detail)
        message = self.assert_rejected(path)
        self.assertIn("Verification is PENDING", message)
        path = self._write(
            self._header("approved", "PASS — 2026-12-16", "PASS — 2026-12-16"),
            detail.replace("- **Verdict**: PASS", "- **Verdict**: REVISE"))
        message = self.assert_rejected(path)
        self.assertIn("Verification header 'PASS' does not match", message)

    def test_cli_accepts_strict_flags_and_rejects_duplicate_usage(self):
        path = self._write(self._header("proposed", None, "PENDING"))
        ok = self.run_cli(path, "--require-review-fields", "--project", "projects/app")
        self.assertEqual(ok.returncode, 0, ok.stdout + ok.stderr)
        bad = self.run_cli(path, "--require-review-fields", "--require-review-fields")
        self.assertEqual(bad.returncode, 2, bad.stdout + bad.stderr)
        self.assertIn("Plan valid", ok.stdout)
        self.assertIn("Usage:", bad.stderr)

    def test_shared_parse_still_ignores_new_fields(self):
        path = self._write(self._header("proposed", None, "PENDING"))
        parsed = parse_plan_document(path.read_text(), "projects/app")
        self.assertNotIn("review", parsed)
        self.assertEqual(parsed["title"], "Demo Plan")


if __name__ == "__main__":
    unittest.main()
