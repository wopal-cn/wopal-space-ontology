"""Read-only wopal-plan/v1 document parsing and validation.

Mirrors the deterministic Markdown contract implemented by the WopalSpace Plan
query parser so the standalone validator and `wopal space plan view` agree on
the same samples. No filesystem writes, queries, or state transitions belong
here.
"""

from __future__ import annotations

import os
import re
from datetime import date
from pathlib import Path

PLAN_FORMAT = "wopal-plan/v1"
KNOWN_FIELDS = ("Format", "Project ID", "Source", "Design Source")

# JavaScript regex semantics used by the WopalSpace parser:
# - \s includes FEFF but excludes C0 separators (1c-1f) and U+0085
# - \d is ASCII-only
# - dot excludes CR, LF, U+2028, U+2029
# - trim uses the same whitespace set as \s
_JS_SPACE_CHARS = (
    "\t\n\v\f\r \u00a0\u1680"
    + "".join(chr(code) for code in range(0x2000, 0x200B))
    + "\u2028\u2029\u202f\u205f\u3000\ufeff"
)
_JS_SPACE_CLASS = (
    "\t\n\v\f\r \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff"
)
_JS_SPACE = f"[{_JS_SPACE_CLASS}]"
_JS_DOT = "[^\r\n\u2028\u2029]"


def _js_trim(value: str) -> str:
    return value.strip(_JS_SPACE_CHARS)


_PLAN_NAME_PATTERN = re.compile(r"\A[a-z0-9][a-z0-9._-]*\Z")
_PROPOSAL_NAME_PATTERN = re.compile(
    r"\A[0-9]{4}-[0-9]{2}-[0-9]{2}-[a-z0-9]+(?:-[a-z0-9]+)*\Z"
)
_ISSUE_SOURCE_PATTERN = re.compile(
    rf"\Aissue:[^/{_JS_SPACE_CLASS}]+/[^/{_JS_SPACE_CLASS}]+/[^/#{_JS_SPACE_CLASS}]+#[1-9][0-9]*\Z"
)
_TITLE_PATTERN = re.compile(rf"\A#{_JS_SPACE}+({_JS_DOT}+?){_JS_SPACE}*\Z")
_SECTION_PATTERN = re.compile(rf"\A##{_JS_SPACE}")
_META_PATTERN = re.compile(
    rf"\A- \*\*([^*]+)\*\*:{_JS_SPACE}*({_JS_DOT}*?){_JS_SPACE}*\Z"
)
_TASK_PATTERN = re.compile(
    rf"\A### Task ([A-Za-z0-9][A-Za-z0-9_-]*):{_JS_SPACE}+({_JS_DOT}+?){_JS_SPACE}*\Z"
)
_HEADING_PATTERN = re.compile(rf"\A#{{1,3}}{_JS_SPACE}")
_DONE_PATTERN = re.compile(r"\A- \[([ xX])\] Done\Z")
_FENCE_OPEN_PATTERN = re.compile(rf"\A{_JS_SPACE}{{0,3}}(`{{3,}}|~{{3,}})")
_HTML_COMMENT_PATTERN = re.compile(r"<!--.*?-->", re.DOTALL)
_ANGLE_GROUP_PATTERN = re.compile(r"<([^<>\n]+)>")
_BRACE_PLACEHOLDER_PATTERN = re.compile(r"\{([^{}\n]+)\}")
_TEMPLATE_BRACE_PLACEHOLDERS = frozenset(
    {"plan_name", "project_id", "source_locator", "design_source"}
)

# Author-only template guidance carried over from the legacy Plan check. Only
# the residue rules stay; lifecycle metadata and routing checks are gone.
_AUTHOR_PLACEHOLDER_PREFIXES = (
    "type(scope): delivered result",
    "Describe ",
    "Current architecture",
    "Research summary",
    "Contract definition",
    "List ",
    "excluded item",
    "component",
    "role in this change",
    "behavioral criterion",
    "user-visible behavior",
    "what the user is validating",
    "project spec section",
    "setup condition",
    "one real copy-paste command",
    "action ",
    "specific observable result",
    "logs, diff, screenshot",
    "user-validation confirmation",
    "Agent Verification entries",
    "required for project/phase Plans",
    "observable outcome",
    "important boundary",
    "files/docs the Plan author",
    "optional: task-local contract",
    "optional: hard implementation limits",
    "executable command",
    "controller accepted this Task",
    "agent name",
    "assignment rationale",
    "decision and rationale",
    "context document path",
    "item 1",
    "item 2",
    "brief reason when false",
    "backfilled by the controller after acceptance",
    "replace with a manual validation scenario",
    # Current wopal-plan/v1 template placeholders.
    "One-sentence implementation goal",
    "Context the reviewer and implementer need",
    "Cross-Task constraints",
    "verification item and pass standard",
    "task title",
    "authorized target clause",
    "important failure or boundary outcome",
    "optional task-local contract",
    "optional hard implementation limits",
    "real command(s) or clear pass standard",
)
_AUTHOR_PLACEHOLDER_EXACT = ("paths",)


class PlanDocumentError(Exception):
    """Validation failure with a stable error code."""

    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message


def _fail(message: str) -> None:
    raise PlanDocumentError("PLAN_FORMAT_INVALID", message)


def _scan_document(
    document: str,
) -> tuple[str | None, dict[str, str], list[dict], bool, bool]:
    lines = re.split(r"\r?\n", document)
    title: str | None = None
    header = False
    after_header = False
    fence: tuple[str, int] | None = None
    metadata: dict[str, str] = {}
    tasks: list[dict] = []
    ids: set[str] = set()
    current: dict | None = None
    done_seen = False
    duplicate = False
    task_error = False

    for line in lines:
        opening = _FENCE_OPEN_PATTERN.match(line)
        if fence is not None:
            if (opening and opening.group(1)[0] == fence[0]
                    and len(opening.group(1)) >= fence[1]
                    and _js_trim(line) == opening.group(1)):
                fence = None
            continue
        if opening:
            fence = (opening.group(1)[0], len(opening.group(1)))
            continue
        if title is None:
            match = _TITLE_PATTERN.match(line)
            if match:
                title = match.group(1)
                header = True
            continue
        if header and _SECTION_PATTERN.match(line):
            header = False
            after_header = True
        if header:
            meta = _META_PATTERN.match(line)
            if meta and meta.group(1) in KNOWN_FIELDS:
                if meta.group(1) in metadata:
                    duplicate = True
                metadata[meta.group(1)] = meta.group(2)
            continue
        if not after_header:
            continue
        task = _TASK_PATTERN.match(line)
        if task:
            if task.group(1) in ids:
                task_error = True
            ids.add(task.group(1))
            current = {"id": task.group(1), "title": task.group(2), "completed": False}
            tasks.append(current)
            done_seen = False
            continue
        if _HEADING_PATTERN.match(line):
            current = None
            continue
        done = _DONE_PATTERN.match(line)
        if current is not None and done:
            if done_seen:
                task_error = True
            current["completed"] = done.group(1).lower() == "x"
            done_seen = True

    return title, metadata, tasks, duplicate, task_error


def parse_plan_document(document: str, project_id: str) -> dict:
    """Parse a wopal-plan/v1 document the same way the query parser does."""
    title, metadata, tasks, duplicate, task_error = _scan_document(document)

    if not title or not _js_trim(title):
        _fail("Plan title missing")
    fmt = metadata.get("Format")
    if fmt is None:
        raise PlanDocumentError(
            "PLAN_LEGACY_FORMAT_UNSUPPORTED", "Legacy plan format is unsupported"
        )
    if duplicate:
        _fail("Duplicate plan metadata")
    if fmt != PLAN_FORMAT:
        raise PlanDocumentError(
            "PLAN_FORMAT_UNSUPPORTED", "Unsupported plan format"
        )
    if task_error:
        _fail("Duplicate task identity or completion marker")

    source = metadata.get("Source")
    proposal_prefix = f"proposal:{project_id}:"
    valid_proposal = bool(
        source
        and source.startswith(proposal_prefix)
        and _PROPOSAL_NAME_PATTERN.match(source[len(proposal_prefix):])
    )
    valid_issue = bool(
        project_id != ".wopal"
        and source
        and _ISSUE_SOURCE_PATTERN.match(source)
    )
    if metadata.get("Project ID") != project_id or not source or not (valid_proposal or valid_issue):
        _fail("Invalid plan identity or source")

    design_source = metadata.get("Design Source")
    parsed = {
        "title": title,
        "projectId": project_id,
        "source": source,
        "tasks": tasks,
        "taskSummary": {
            "total": len(tasks),
            "completed": sum(1 for task in tasks if task["completed"]),
        },
    }
    if design_source is not None:
        parsed["designSource"] = design_source
    return parsed


def _locate_plan(path: Path) -> tuple[Path, list[tuple[str, Path]]]:
    """Derive candidate (project_id, project_dir) pairs from the lexical path.

    A trailing `done` before the plan filename may be the archive marker of the
    parent project or a real project directory segment; both interpretations are
    returned for selection by a project ID supplied by the caller.
    """
    absolute = Path(os.path.abspath(str(path)))
    parts = absolute.parts
    marker_index = None
    for index in range(len(parts) - 2):
        if parts[index] == ".wopal-space" and parts[index + 1] == "plans":
            marker_index = index
    if marker_index is None:
        raise PlanDocumentError(
            "PLAN_SCOPE_INVALID", "Plan document is outside .wopal-space/plans"
        )
    base = Path(*parts[: marker_index + 2])
    remainder = parts[marker_index + 2:]
    if not remainder or not remainder[-1].endswith(".md"):
        raise PlanDocumentError(
            "PLAN_SCOPE_INVALID", "Plan document must be a .md file"
        )
    plan_name = remainder[-1][:-3]
    if not _PLAN_NAME_PATTERN.match(plan_name):
        raise PlanDocumentError("PLAN_SCOPE_INVALID", "Invalid plan name")
    project_parts = list(remainder[:-1])
    if not project_parts or any(part in {"", ".", ".."} for part in project_parts):
        raise PlanDocumentError(
            "PLAN_SCOPE_INVALID", "Plan document escapes its project scope"
        )
    if project_parts[0] == ".wopal":
        if project_parts in ([".wopal"], [".wopal", "done"]):
            return base, [(".wopal", base / ".wopal")]
        raise PlanDocumentError(
            "PLAN_SCOPE_INVALID", "Plan document escapes its project scope"
        )
    if ".wopal" in project_parts:
        raise PlanDocumentError(
            "PLAN_SCOPE_INVALID", "Plan document escapes its project scope"
        )
    active_rel = "/".join(project_parts)
    candidates = [
        (f"projects/{active_rel}", base.joinpath(*project_parts))
    ]
    if len(project_parts) > 1 and project_parts[-1] == "done":
        archived_rel = "/".join(project_parts[:-1])
        candidates.append(
            (f"projects/{archived_rel}", base.joinpath(*project_parts[:-1]))
        )
    return base, candidates


def plan_project_candidates(path: str | Path) -> tuple[str, ...]:
    """Return lexical owner candidates; the caller verifies actual project identity."""
    _, candidates = _locate_plan(Path(path))
    return tuple(project_id for project_id, _ in candidates)


def _select_project(
    candidates: list[tuple[str, Path]], expected_project: str | None
) -> tuple[str, Path]:
    if expected_project is not None:
        for project_id, directory in candidates:
            if project_id == expected_project:
                return project_id, directory
        raise PlanDocumentError("PLAN_SCOPE_INVALID", "Plan path does not match the supplied project")
    if len(candidates) != 1:
        raise PlanDocumentError(
            "PLAN_SCOPE_INVALID", "Ambiguous Plan path; pass --project with the verified project ID"
        )
    return candidates[0]


def _contained(root: Path, path: Path) -> bool:
    try:
        rel = os.path.relpath(str(path), str(root))
    except ValueError:
        return False
    return not os.path.isabs(rel) and rel != ".." and not rel.startswith(".." + os.sep)


def _resolve_strict(path: Path, message: str) -> Path:
    try:
        return path.resolve(strict=True)
    except (OSError, RuntimeError):
        raise PlanDocumentError("PLAN_PATH_ESCAPE", message)


def _mask_fenced_blocks(content: str) -> str:
    lines = re.split(r"\r?\n", content)
    masked: list[str] = []
    fence: tuple[str, int] | None = None
    for line in lines:
        opening = _FENCE_OPEN_PATTERN.match(line)
        if fence is not None:
            masked.append("")
            if (opening and opening.group(1)[0] == fence[0]
                    and len(opening.group(1)) >= fence[1]
                    and _js_trim(line) == opening.group(1)):
                fence = None
            continue
        if opening:
            fence = (opening.group(1)[0], len(opening.group(1)))
            masked.append("")
            continue
        masked.append(line)
    return "\n".join(masked)


def check_template_residue(content: str) -> list[str]:
    """Reject author-only template guidance while allowing metavariables."""
    issues: list[str] = []
    visible = _mask_fenced_blocks(content)
    if _HTML_COMMENT_PATTERN.search(visible):
        issues.append("Template residue: HTML comment remains in Plan")
    for match in _ANGLE_GROUP_PATTERN.finditer(visible):
        inner = match.group(1).strip()
        if inner in _AUTHOR_PLACEHOLDER_EXACT or inner.startswith(_AUTHOR_PLACEHOLDER_PREFIXES):
            line = visible[:match.start()].count("\n") + 1
            issues.append(f"[L{line}] Template residue: author placeholder '<{inner}>'")
    for match in _BRACE_PLACEHOLDER_PATTERN.finditer(visible):
        inner = match.group(1).strip()
        if inner in _TEMPLATE_BRACE_PLACEHOLDERS:
            line = visible[:match.start()].count("\n") + 1
            issues.append(
                f"[L{line}] Template residue: template placeholder '{{{inner}}}'"
            )
    return issues


# Review/Verification header fields and their temporary detail sections. These
# stay out of the shared query parser (KNOWN_FIELDS): the document validator
# owns this quality check without changing what `wopal space plan view` reads.
_REVIEW_FIELDS = ("Status", "Review", "Verification")
_ALLOWED_STATUSES = ("proposed", "approved", "done")
# A review record's first line states exactly one verdict and nothing else, so
# `PASS / BLOCK` or two verdict lines cannot be read as a pass by prefix match.
_VERDICT_DETAIL_PATTERN = re.compile(r"^- \*\*Verdict\*\*:\s*(PASS|REVISE|BLOCK)\s*$")
_VERDICT_FIELD_PATTERN = re.compile(r"^(PASS|REVISE|BLOCK)\s+\u2014\s+(\d{4}-\d{2}-\d{2})$")
_SKIP_FIELD_PATTERN = re.compile(r"^SKIPPED\s+\u2014\s+(\d{4}-\d{2}-\d{2})$")
_DETAIL_REVIEW = "Review"
_DETAIL_VERIFICATION = "Review and Verification"
_UNRESOLVED_VERDICTS = ("BLOCK", "REVISE")


def _is_real_date(value: str) -> bool:
    try:
        date.fromisoformat(value)
    except ValueError:
        return False
    return True


def _scan_review_meta(content: str) -> dict[str, list[tuple[int, str]]]:
    """Header metadata hits for the validation-only fields, before `## `."""
    lines = re.split(r"\r?\n", content)
    header_lines: list[tuple[int, str]] = []
    fence: tuple[str, int] | None = None
    started = False
    for number, line in enumerate(lines, 1):
        opening = _FENCE_OPEN_PATTERN.match(line)
        if fence is not None:
            if (opening and opening.group(1)[0] == fence[0]
                    and len(opening.group(1)) >= fence[1]
                    and _js_trim(line) == opening.group(1)):
                fence = None
            continue
        if opening:
            fence = (opening.group(1)[0], len(opening.group(1)))
            continue
        if not started:
            if _TITLE_PATTERN.match(line):
                started = True
            continue
        if _SECTION_PATTERN.match(line):
            break
        header_lines.append((number, line))
    fields: dict[str, list[tuple[int, str]]] = {key: [] for key in _REVIEW_FIELDS}
    for number, line in header_lines:
        meta = _META_PATTERN.match(line)
        if meta and meta.group(1) in fields:
            fields[meta.group(1)].append((number, _js_trim(meta.group(2))))
    return fields


def _scan_detail_sections(content: str) -> list[dict]:
    """`## Review` / `## Review and Verification` sections with line numbers."""
    lines = re.split(r"\r?\n", content)
    sections: list[dict] = []
    current: dict | None = None
    fence: tuple[str, int] | None = None
    for number, line in enumerate(lines, 1):
        opening = _FENCE_OPEN_PATTERN.match(line)
        if fence is not None:
            if (opening and opening.group(1)[0] == fence[0]
                    and len(opening.group(1)) >= fence[1]
                    and _js_trim(line) == opening.group(1)):
                fence = None
            if current is not None:
                current["body"].append("")
            continue
        if opening:
            fence = (opening.group(1)[0], len(opening.group(1)))
            if current is not None:
                current["body"].append("")
            continue
        if _SECTION_PATTERN.match(line):
            if current is not None:
                sections.append(current)
                current = None
            name = line[2:].strip()
            if name in (_DETAIL_REVIEW, _DETAIL_VERIFICATION):
                current = {"name": name, "line": number, "body": []}
            continue
        if current is not None:
            current["body"].append(line)
    if current is not None:
        sections.append(current)
    return sections


def _parse_field_value(value: str) -> tuple[str, str | None]:
    """Classify a Review/Verification value: pending, verdict, skipped, invalid."""
    if value == "PENDING":
        return "pending", None
    match = _VERDICT_FIELD_PATTERN.match(value)
    if match and _is_real_date(match.group(2)):
        return "verdict", match.group(1)
    match = _SKIP_FIELD_PATTERN.match(value)
    if match and _is_real_date(match.group(1)):
        return "skipped", None
    return "invalid", None


def _detail_verdict(section: dict) -> str | None:
    """The verdict stated by a detail's first non-blank line, or None.

    The line must carry exactly one verdict: `PASS / BLOCK` or a trailing
    second verdict is not a valid record line, never a pass.
    """
    for line in section["body"]:
        if line.strip():
            match = _VERDICT_DETAIL_PATTERN.match(line.strip())
            return match.group(1) if match else None
    return None


def check_review_fields(content: str, require_fields: bool = False) -> list[str]:
    """Validate optional Review and required Verification headers and details.

    Under `require_fields`, `Status` and `Verification` are required while
    `Review` stays optional (omit when unreviewed; when present, only real
    verdicts `PASS / REVISE / BLOCK — YYYY-MM-DD` are allowed). Default checks
    remain compatible with legacy documents missing fields or carrying legacy
    `Review: PENDING` / `SKIPPED — YYYY-MM-DD`, while validating present fields.
    """
    issues: list[str] = []
    meta = _scan_review_meta(content)

    status_values: list[tuple[int, str]] = []
    if len(meta["Status"]) > 1:
        issues.append(
            f"[L{meta['Status'][1][0]}] Duplicate header field 'Status'; keep one state"
        )
    elif not meta["Status"]:
        if require_fields:
            issues.append("Missing header field 'Status'; expected proposed, approved, or done")
    else:
        status_values = meta["Status"]
        status_line, status_value = status_values[0]
        if status_value not in _ALLOWED_STATUSES:
            issues.append(
                f"[L{status_line}] Invalid 'Status' value '{status_value}'; "
                "expected proposed, approved, or done"
            )

    parsed_fields: dict[str, tuple[str, str | None] | None] = {}
    for field in ("Review", "Verification"):
        if field == "Review":
            allowed = "PASS/REVISE/BLOCK \u2014 YYYY-MM-DD (or omit when unreviewed)"
        else:
            allowed = "PENDING or PASS/REVISE/BLOCK \u2014 YYYY-MM-DD"
        hits = meta[field]
        if len(hits) > 1:
            issues.append(
                f"[L{hits[1][0]}] Duplicate header field '{field}'; keep at most one"
            )
            parsed_fields[field] = None
            continue
        if not hits:
            if require_fields and field == "Verification":
                issues.append(
                    f"Missing header field '{field}'; expected {allowed}"
                )
            parsed_fields[field] = None
            continue
        line_number, value = hits[0]
        kind, verdict = _parse_field_value(value)
        if (
            kind == "invalid"
            or (field == "Verification" and kind == "skipped")
            or (field == "Review" and require_fields and kind in ("pending", "skipped"))
        ):
            issues.append(
                f"[L{line_number}] Invalid '{field}' value '{value}'; expected {allowed}"
            )
            parsed_fields[field] = None
        else:
            parsed_fields[field] = (kind, verdict)

    sections = _scan_detail_sections(content)
    review_sections = [s for s in sections if s["name"] == _DETAIL_REVIEW]
    verification_sections = [s for s in sections if s["name"] == _DETAIL_VERIFICATION]
    for name, items in (
        (_DETAIL_REVIEW, review_sections),
        (_DETAIL_VERIFICATION, verification_sections),
    ):
        if len(items) > 1:
            issues.append(
                f"[L{items[1]['line']}] Duplicate '## {name}' section; keep one section"
            )
        for item in items:
            verdict_lines = [
                line.strip()
                for line in item["body"]
                if line.strip().startswith("- **Verdict**:")
            ]
            if _detail_verdict(item) is None or len(verdict_lines) != 1:
                issues.append(
                    f"[L{item['line']}] '## {name}' must start with one "
                    "'- **Verdict**: PASS | REVISE | BLOCK' line"
                )
    if review_sections and verification_sections:
        if review_sections[0]["line"] > verification_sections[0]["line"]:
            issues.append(
                f"[L{review_sections[0]['line']}] '## Review' must precede "
                "'## Review and Verification'"
            )

    status = status_values[0][1] if len(status_values) == 1 else None
    review_field = parsed_fields.get("Review")
    verification_field = parsed_fields.get("Verification")
    review_section = review_sections[0] if len(review_sections) == 1 else None
    verification_section = (
        verification_sections[0] if len(verification_sections) == 1 else None
    )

    def add_mismatch(message: str, line: int | None = None) -> None:
        where = f"[L{line}] " if line is not None else ""
        issues.append(f"{where}{message}")

    review_field_line = meta["Review"][0][0] if meta["Review"] else None
    verification_field_line = meta["Verification"][0][0] if meta["Verification"] else None

    if status == "proposed":
        if verification_section is not None:
            add_mismatch(
                "'## Review and Verification' is not allowed while Status is proposed",
                verification_section["line"],
            )
        if review_field is None:
            if require_fields and review_section is not None and not meta["Review"]:
                add_mismatch(
                    "'## Review' details require a matching 'Review' header verdict",
                    review_section["line"],
                )
        else:
            kind, verdict = review_field
            if kind in ("pending", "skipped"):
                if review_section is not None:
                    add_mismatch(
                        f"Review is {kind.upper()} but '## Review' details are present",
                        review_field_line,
                    )
            elif kind == "verdict":
                if review_section is not None:
                    if _detail_verdict(review_section) != verdict:
                        add_mismatch(
                            f"Review header '{verdict}' does not match the "
                            f"'## Review' verdict '{_detail_verdict(review_section)}'",
                            review_field_line,
                        )
                elif verdict in _UNRESOLVED_VERDICTS:
                    add_mismatch(
                        f"Review '{verdict}' requires a retained '## Review' detail; "
                        "an unresolved pre-implementation review cannot stand without its basis",
                        review_field_line,
                    )
        if verification_field is not None and verification_field[0] != "pending":
            add_mismatch(
                "Verification must be PENDING while Status is proposed",
                verification_field_line,
            )
    elif status == "approved":
        if review_field is None:
            if require_fields and review_section is not None and not meta["Review"]:
                add_mismatch(
                    "'## Review' details require a matching 'Review' header verdict",
                    review_section["line"],
                )
        else:
            kind, verdict = review_field
            if kind == "pending":
                add_mismatch(
                    "Review cannot stay PENDING once Status is approved",
                    review_field_line,
                )
            elif kind == "skipped":
                if review_section is not None:
                    add_mismatch(
                        "Review is SKIPPED but '## Review' details are present",
                        review_field_line,
                    )
            elif kind == "verdict":
                if verdict in _UNRESOLVED_VERDICTS and review_section is None:
                    add_mismatch(
                        f"Review '{verdict}' requires a retained '## Review' detail; "
                        "an unresolved pre-implementation review cannot stand without its basis",
                        review_field_line,
                    )
                elif review_section is not None and _detail_verdict(review_section) != verdict:
                    add_mismatch(
                        f"Review header '{verdict}' does not match the "
                        f"'## Review' verdict '{_detail_verdict(review_section)}'",
                        review_field_line,
                    )
        if verification_field is not None:
            kind, verdict = verification_field
            if kind == "pending":
                if verification_section is not None:
                    add_mismatch(
                        f"Verification is {kind.upper()} but '## Review and Verification' "
                        "details are present",
                        verification_field_line,
                    )
            elif kind == "verdict":
                if verification_section is None:
                    add_mismatch(
                        "Verification verdict requires a matching "
                        "'## Review and Verification' section",
                        verification_field_line,
                    )
                elif _detail_verdict(verification_section) != verdict:
                    add_mismatch(
                        f"Verification header '{verdict}' does not match the "
                        "'## Review and Verification' verdict "
                        f"'{_detail_verdict(verification_section)}'",
                        verification_field_line,
                    )
    elif status == "done":
        for section in review_sections:
            add_mismatch(
                f"'## {section['name']}' details must be removed once Status is done",
                section["line"],
            )
        if review_field is not None:
            kind, verdict = review_field
            if kind == "pending":
                add_mismatch(
                    "Review cannot stay PENDING once Status is done", review_field_line
                )
            elif kind == "verdict" and verdict in _UNRESOLVED_VERDICTS:
                add_mismatch(
                    f"Review cannot be '{verdict}' once Status is done; "
                    "record the passing review or omit Review if unreviewed",
                    review_field_line,
                )
        if verification_field is not None:
            kind, verdict = verification_field
            if kind == "pending":
                add_mismatch(
                    "Verification cannot stay PENDING once Status is done",
                    verification_field_line,
                )
            elif kind == "verdict" and verdict in _UNRESOLVED_VERDICTS:
                add_mismatch(
                    f"Verification cannot be '{verdict}' once Status is done; "
                    "record the passing verification after review findings are resolved",
                    verification_field_line,
                )
            elif (
                kind == "verdict"
                and verification_section is not None
                and _detail_verdict(verification_section) != verdict
            ):
                add_mismatch(
                    f"Verification header '{verdict}' does not match the "
                    "'## Review and Verification' verdict "
                    f"'{_detail_verdict(verification_section)}'",
                    verification_field_line,
                )
        elif (
            verification_section is not None
            and _detail_verdict(verification_section) in _UNRESOLVED_VERDICTS
        ):
            add_mismatch(
                "'## Review and Verification' cannot keep an unresolved verdict once Status is done",
                verification_section["line"],
            )
    else:
        # Legacy document without a recognized Status: validate any present
        # field against present details, without inventing a stage.
        if review_field is not None:
            kind, verdict = review_field
            if review_section is not None:
                if kind == "verdict":
                    if _detail_verdict(review_section) != verdict:
                        add_mismatch(
                            f"Review header '{verdict}' does not match the "
                            f"'## Review' verdict '{_detail_verdict(review_section)}'",
                            review_field_line,
                        )
                else:
                    add_mismatch(
                        f"Review is {kind.upper()} but '## Review' details are present",
                        review_field_line,
                    )
        if verification_field is not None:
            kind, verdict = verification_field
            if verification_section is not None:
                if kind == "verdict":
                    if _detail_verdict(verification_section) != verdict:
                        add_mismatch(
                            f"Verification header '{verdict}' does not match the "
                            "'## Review and Verification' verdict "
                            f"'{_detail_verdict(verification_section)}'",
                            verification_field_line,
                        )
                else:
                    add_mismatch(
                        f"Verification is {kind.upper()} but "
                        "'## Review and Verification' details are present",
                        verification_field_line,
                    )
    return issues


def validate_plan_file(path: str | Path, expected_project: str | None = None,
                      require_review_fields: bool = False, *, flow_fields: bool = False) -> dict:
    """Validate a Plan file in place (read-only) and return its parsed form."""
    plan_path = Path(path)
    try:
        plan_path.lstat()
    except FileNotFoundError:
        raise PlanDocumentError("PLAN_NOT_FOUND", "Plan not found")
    except OSError:
        raise PlanDocumentError("PLAN_FORMAT_INVALID", "Unable to read plan document")

    real_file = _resolve_strict(plan_path, "Plan path is inaccessible")
    if not plan_path.is_file():
        raise PlanDocumentError("PLAN_SCOPE_INVALID", "Plan document is not a file")
    base, candidates = _locate_plan(plan_path)
    project_id, project_dir = _select_project(candidates, expected_project)
    space_root = base.parents[1]
    root_real = _resolve_strict(space_root, "Plan directory escapes its scope")
    base_real = _resolve_strict(base, "Plan directory escapes its scope")
    dir_real = _resolve_strict(project_dir, "Plan directory escapes its scope")
    if not _contained(root_real, base_real) or not _contained(base_real, dir_real):
        raise PlanDocumentError(
            "PLAN_PATH_ESCAPE", "Plan directory escapes its scope"
        )
    if not _contained(dir_real, real_file):
        raise PlanDocumentError(
            "PLAN_PATH_ESCAPE", "Plan document escapes its scope"
        )

    try:
        content = real_file.read_bytes().decode("utf-8", errors="replace")
    except OSError:
        raise PlanDocumentError("PLAN_FORMAT_INVALID", "Unable to read plan document")

    parsed = parse_plan_document(content, project_id)

    issues = check_template_residue(content)
    issues.extend(check_review_fields(content, require_review_fields))
    if issues:
        raise PlanDocumentError(
            "PLAN_DOCUMENT_INVALID",
            f"{len(issues)} issue(s) in {plan_path}\n" + "\n".join(issues),
        )
    if flow_fields:
        parsed["flow"] = {
            field.lower(): hits[0][1] if hits else None
            for field, hits in _scan_review_meta(content).items()
        }
        parsed["flow"]["verification_verdict"] = _parse_field_value(
            parsed["flow"]["verification"] or "")[1]
    return parsed
