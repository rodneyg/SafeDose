import json
import os
from pathlib import Path
import re
import subprocess

pr = json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text())["pull_request"]
number = int(pr["number"])
date = pr["merged_at"][:10]
# Keep event data on one line and preserve the plain-text formats read by the pages.
title = re.sub(r"\s+", " ", pr["title"]).strip().replace("—", ",").replace("|", "-")
if not title:
    raise ValueError("PR title is empty")

body = pr.get("body") or ""
match = re.search(r"^## Changelog\s*\r?\n([\s\S]*?)(?=^## (?!#)(?!New\s*$|Improved\s*$|Fixed\s*$)|\Z)", body, re.M)
section = re.sub(r"<!--.*?(?:-->|\Z)", "", match.group(1) if match else "", flags=re.S).strip()
if re.match(r"^Not applicable\b", section, re.I):
    raise SystemExit(0)

repository = (json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text())
              .get("repository", {}).get("full_name") or os.environ.get("GITHUB_REPOSITORY"))
if not repository:
    raise ValueError("Repository name is missing from the event")
changed = subprocess.check_output(
    ["gh", "api", "--paginate", "--jq", ".[].filename",
     f"repos/{repository}/pulls/{number}/files?per_page=100"], text=True
).splitlines()
artifact = re.compile(r"^(?:T-\d+/|evidence/|RESULT\.md$|ATTEMPTS\.md$|CHECKPOINT\.md$|pending-[^/]+\.tsv$)")
if changed and all(artifact.match(name) for name in changed):
    raise SystemExit(0)

groups = {"New": [], "Improved": [], "Fixed": []}
current = None
for line in section.splitlines():
    heading = re.match(r"^#{2,3} (New|Improved|Fixed)\s*$", line)
    if heading:
        current = heading.group(1)
    elif current and re.match(r"^[-*] ", line):
        note = re.sub(r"\s+", " ", line[2:]).strip().replace("—", ",").replace("|", "-")
        if note:
            groups[current].append(note)
if not any(groups.values()):
    raise SystemExit(0)

path = Path("changelog") / f"{date}-pr-{number}.md"
if not path.exists():
    notes = "\n".join(f"## {group}\n" + "\n".join(f"- {note}" for note in groups[group])
                      for group in ("New", "Improved", "Fixed") if groups[group])
    path.write_text(f"---\ndate: {date}\ntitle: {title}\nstatus: published\nprs: {number}\n---\n{notes}\n")

