import { useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { Button, type ButtonProps } from '@/components/ui/button';
import { useNotebookStore } from '@/store/useNotebookStore';
import { toast } from '@/store/useToastStore';
import { parseNotebookImport } from '@/utils/notebookImport';

export function ImportNotebookButton({
  variant = 'secondary',
  size = 'sm',
  className,
  label = 'Import JSON',
}: {
  variant?: ButtonProps['variant'];
  size?: ButtonProps['size'];
  className?: string;
  label?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const importEntries = useNotebookStore((s) => s.importEntries);
  const [busy, setBusy] = useState(false);

  const handleFile = async (file: File) => {
    if (busy) return;
    setBusy(true);
    try {
      const text = await file.text();
      const parsed = parseNotebookImport(text);
      if (parsed.total === 0) {
        toast.warning('The file contains no notebook records.');
        return;
      }
      if (parsed.entries.length === 0) {
        toast.error(
          `No valid notebook records were found. ${parsed.invalid} record${parsed.invalid === 1 ? '' : 's'} could not be read.`,
        );
        return;
      }

      const { added, copied, skipped } = await importEntries(parsed.entries);
      const total = added + copied;
      const extras: string[] = [];
      if (copied > 0) {
        extras.push(
          `${copied} saved as an imported ${copied === 1 ? 'copy' : 'copies'} because the ID already exists`,
        );
      }
      if (skipped > 0) {
        extras.push(
          `${skipped} identical duplicate${skipped === 1 ? '' : 's'} skipped`,
        );
      }
      if (parsed.invalid > 0) {
        extras.push(
          `${parsed.invalid} invalid record${parsed.invalid === 1 ? '' : 's'} skipped`,
        );
      }
      const suffix = extras.length > 0 ? ` ${extras.join('. ')}.` : '';
      if (total > 0) {
        toast.success(
          `Imported ${total} record${total === 1 ? '' : 's'} into the notebook.${suffix}`,
        );
      } else {
        toast.warning(`No new records were imported.${suffix}`);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not import this notebook file.');
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept=".json,application/json"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void handleFile(file);
        }}
      />
      <Button
        variant={variant}
        size={size}
        className={className}
        onClick={() => inputRef.current?.click()}
        disabled={busy}
      >
        <Upload className="size-3.5" />
        {busy ? 'Importing…' : label}
      </Button>
    </>
  );
}
