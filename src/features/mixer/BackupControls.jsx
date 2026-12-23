import { useRef, useState } from "react";
import { backupFileName } from "./backup";

/** How long the browser gets to start a download before its data is released. */
const DOWNLOAD_GRACE_MS = 60_000;

/**
 * Save everything the app keeps in this browser to a file, or bring it back from one.
 *
 * @param {object} props
 * @param {() => string} props.onBackup returns the text of the backup file
 * @param {(text: string) => string} props.onRestore restores it and says what it did;
 *   throws an Error with a message for the user, and changes nothing, if the file is bad
 */
export function BackupControls({ onBackup, onRestore }) {
  const fileRef = useRef(/** @type {HTMLInputElement | null} */ (null));
  const [result, setResult] = useState(
    /** @type {{ text: string, failed: boolean } | null} */ (null),
  );

  function handleBackup() {
    const url = URL.createObjectURL(new Blob([onBackup()], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = backupFileName();
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), DOWNLOAD_GRACE_MS);
    setResult(null);
  }

  /** @param {import("react").ChangeEvent<HTMLInputElement>} event */
  async function handleFile(event) {
    const input = event.target;
    const [file] = input.files;
    if (!file) return;
    try {
      const text = await file.text().catch(() => {
        throw new Error("This file could not be opened.");
      });
      setResult({ text: onRestore(text), failed: false });
    } catch (cause) {
      setResult({ text: `Nothing restored. ${cause.message}`, failed: true });
    }
    input.value = ""; // so choosing the same file again counts as a change
  }

  return (
    <div className="flex flex-col gap-1 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={handleBackup} className="min-h-11 rounded-md border px-3">
          Back up
        </button>
        <button
          type="button"
          onClick={() => fileRef.current.click()}
          className="min-h-11 rounded-md border px-3"
        >
          Restore
        </button>
        <p className="min-w-40 flex-1 opacity-75">Mixes and stars are kept only in this browser.</p>
      </div>
      {/* The button above opens this input's file picker. */}
      <input
        ref={fileRef}
        type="file"
        accept=".json,application/json"
        aria-label="Backup file"
        onChange={handleFile}
        className="hidden"
      />
      {result && (
        <p
          role={result.failed ? "alert" : "status"}
          className={result.failed ? "text-danger" : undefined}
        >
          {result.text}
        </p>
      )}
    </div>
  );
}
