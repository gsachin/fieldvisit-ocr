# Anita Operations bug-fix handoff

## What is inside
| Path | Use |
| --- | --- |
| `docs/handoff/anita-bugfix.md` | The specification: analysis and design, handoff prompt, work orders. Goes into the repository. |
| `prompts/PROMPT.txt` | The prompt to paste into the AI agent. |
| `reference/` | Your four original files (bug sheets and requirement documents), for you to check against. |

## Set up (once)
1. Unzip the file.
2. Open `docs/handoff/anita-bugfix.md` and find the **Decisions** table under "Work orders". Fill in the Answer column. A dash means the dependent tasks stay blocked.
3. Put the specification on the base branch:

        git clone https://github.com/gsachin/fieldvisit-ocr.git
        cd fieldvisit-ocr
        git checkout manual-qa-fix
        mkdir -p docs/handoff
        cp /path/to/anita-handoff/docs/handoff/anita-bugfix.md docs/handoff/
        git add docs/handoff/anita-bugfix.md
        git commit -m "Add bug-fix handoff specification"

   This commit moves the branch past `67879bf`, the commit that was analysed. The agent will notice and re-check files, which is expected.

4. Give the agent no production credentials or data.

## Run one task
1. Create a branch: `git checkout manual-qa-fix && git checkout -b fix/T0`
2. Copy `prompts/PROMPT.txt` and replace `<T0 ... T15>` with one task ID.
3. Paste it into the agent, opened at the repository root. Use a new session for each task.
4. Check the report against "Reviewing what comes back" in the specification, and run the tests yourself.
5. Merge only what passes, then start the next task.

If the agent cannot read repository files (a plain chat window), attach the specification and the source files named in the work order along with the prompt. It cannot run tests there, so expect NOT RUN and run them yourself.

## Order of work
| Step | Tasks | Note |
| --- | --- | --- |
| 1 | T0 | Baseline only, no code changes |
| 2 | T1, T2 | Unblocks quotation issue. A person must then set the company GSTIN and state code |
| 3 | T3 to T6 | T3 after T1; T6 after T4 and T5 |
| 4 | T7 part A, T9, T10, T11, T12 | T9 is reproduction first |
| 5 | T8, T7 part B | Need decisions D8 and D9 |
| 6 | T13, T14, T15 | Need decisions; review the design notes before any code |

## If something goes wrong
- **Agent stops and asks:** answer in the specification, commit, and start the task again.
- **Agent says tests pass but shows no output:** treat them as not run.
- **Agent edits files outside the task:** discard the branch and rerun.
- **More failures than the baseline:** do not merge.

## Keep in mind
- No bug was reproduced during the analysis, and the Android app was not built.
- `reference/` holds internal business documents. Keep it out of the repository and share the zip only with people allowed to see them.
