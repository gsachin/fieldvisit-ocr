# Local Fork — Safety Notes

- **Created:** 2026-12-05
- **Source:** `D:\Guruji\fieldvisit-ocr` (original remains untouched)
- **Branch:** `feat/windows-db-bootstrap`
- **Remotes:** none. The public `origin` (`github.com/gsachin/fieldvisit-ocr`) was removed from this clone; there is no push/fetch target.
- **Working tree:** all uncommitted tracked changes and untracked files from the source were copied, including `docs/sdlc/`. Nothing was committed or pushed.
- **Not copied:** `backend/.venv`, `dashboard/node_modules`, build/cache directories (ignored). Recreate the environment in this fork before running tests:
  ```bash
  cd backend
  python3.11 -m venv .venv
  .venv/Scripts/python.exe -m pip install -r requirements-dev.txt
  ```
  (Use the Python version and commands that match your machine; the original used Python 3.14.7 on Windows.)
- **Purpose:** keep the current planning/analysis work and code fixes away from the public open-source repository.
- **If you need to sync later:** add the source as a local remote only, never a public URL:
  ```bash
  git remote add local-source D:/Guruji/fieldvisit-ocr
  ```
  Do not add `github.com/gsachin/fieldvisit-ocr` unless you explicitly intend to publish.
