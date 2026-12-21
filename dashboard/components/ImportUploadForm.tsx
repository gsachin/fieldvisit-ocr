"use client";

import {
  useActionState,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
} from "react";

import type { ImportDataset } from "@/lib/imports";
import {
  IMPORT_MAX_ROWS,
  INITIAL_IMPORT_ACTION_STATE,
  importDatasetLabel,
  validateImportFileSelection,
  type ImportActionState,
} from "@/lib/imports";

export function ImportUploadForm({
  dataset,
  action,
}: {
  dataset: ImportDataset;
  action: (
    state: ImportActionState,
    formData: FormData,
  ) => Promise<ImportActionState>;
}) {
  const [state, formAction, pending] = useActionState(
    action,
    INITIAL_IMPORT_ACTION_STATE,
  );
  const [clientError, setClientError] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  function checkFile(file: File | undefined): string | null {
    if (!file) return "Choose a CSV file to upload.";
    return validateImportFileSelection({ name: file.name, size: file.size });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    const file = inputRef.current?.files?.[0];
    const error = checkFile(file);
    if (error) {
      event.preventDefault();
      setClientError(error);
      inputRef.current?.focus();
      return;
    }
    setClientError(null);
  }

  function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    const dropped = event.dataTransfer.files?.[0];
    if (!dropped) return;
    const error = checkFile(dropped);
    setClientError(error);
    setFileName(dropped.name);
    if (!error && inputRef.current) {
      try {
        inputRef.current.files = event.dataTransfer.files;
      } catch {
        // Browsers that forbid assigning FileList still allow the picker.
      }
    }
  }

  const error = clientError ?? state.error;
  return (
    <form action={formAction} onSubmit={handleSubmit}>
      <input type="hidden" name="dataset" value={dataset} />
      {error ? (
        <div className="banner banner-error" role="alert">
          {error}
        </div>
      ) : null}

      {dataset === "materials" ? (
        <div className="field">
          <label htmlFor="import-mode">Mode</label>
          <select id="import-mode" name="mode" defaultValue="create_only">
            <option value="create_only">
              Create only — existing codes are errors
            </option>
            <option value="upsert">
              Upsert — update existing materials by code
            </option>
          </select>
          <span className="field-hint">
            Upsert updates existing materials by code and enforces lifecycle
            guards (unit/serialised locks, deactivation blockers). Blank CSV
            cells clear editable optional fields except GST, which keeps its
            stored value when blank.
          </span>
        </div>
      ) : null}

      <div className="field">
        <label htmlFor="import-file">
          CSV file for {importDatasetLabel(dataset)}
        </label>
        <label
          className="import-dropzone"
          htmlFor="import-file"
          onDragOver={(event) => event.preventDefault()}
          onDrop={handleDrop}
        >
          <strong>
            {fileName ? fileName : "Choose a CSV file or drop it here"}
          </strong>
          <span className="field-hint">
            UTF-8 comma-separated CSV, max 5 MB and {IMPORT_MAX_ROWS.toLocaleString("en-IN")}{" "}
            data rows. Header names must match the template exactly.
          </span>
          <input
            ref={inputRef}
            id="import-file"
            name="file"
            type="file"
            accept=".csv,text/csv"
            required
            onChange={(event) => {
              const file = event.target.files?.[0];
              setFileName(file?.name ?? "");
              setClientError(null);
            }}
          />
        </label>
      </div>

      <div className="form-actions">
        <button className="btn btn-primary" type="submit" disabled={pending}>
          {pending ? "Validating…" : "Upload & validate"}
        </button>
      </div>
    </form>
  );
}
