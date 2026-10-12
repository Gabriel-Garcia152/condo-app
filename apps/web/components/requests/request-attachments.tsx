"use client";

import { useState, useRef } from "react";
import type { IAttachment } from "@condo-app/shared-types";
import {
  AttachmentType,
} from "@condo-app/shared-types";
import {
  uploadAttachment,
  deleteAttachment,
} from "@/services/attachments";
import { Button } from "@/components/ui/button";
import {
  Upload,
  Trash,
  FileImage,
  WarningCircle,
} from "@phosphor-icons/react";

const TYPE_OPTIONS: { value: AttachmentType; label: string }[] = [
  { value: AttachmentType.ISSUE_EVIDENCE, label: "Evidência" },
  { value: AttachmentType.BUDGET_DOC, label: "Documento de Orçamento" },
  { value: AttachmentType.WORK_PROOF, label: "Comprovação de Serviço" },
  { value: AttachmentType.INVOICE, label: "Nota Fiscal" },
];

const SECTIONS: { type: AttachmentType; label: string }[] = [
  { type: AttachmentType.ISSUE_EVIDENCE, label: "Evidências" },
  { type: AttachmentType.BUDGET_DOC, label: "Documentos de Orçamento" },
  { type: AttachmentType.WORK_PROOF, label: "Comprovação de Serviço" },
  { type: AttachmentType.INVOICE, label: "Notas Fiscais" },
];

const ALL_TYPES: AttachmentType[] = [
  AttachmentType.ISSUE_EVIDENCE,
  AttachmentType.BUDGET_DOC,
  AttachmentType.WORK_PROOF,
  AttachmentType.INVOICE,
];

const MAX_FILE_SIZE = 5 * 1024 * 1024;

export function RequestAttachments({
  requestId,
  attachments: initialAttachments,
  canEdit = true,
  allowedTypes = ALL_TYPES,
}: {
  requestId: string;
  attachments: IAttachment[];
  canEdit?: boolean;
  allowedTypes?: AttachmentType[];
}) {
  const [attachments, setAttachments] = useState<IAttachment[]>(
    initialAttachments
  );
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [type, setType] = useState<AttachmentType>(
    AttachmentType.ISSUE_EVIDENCE
  );
  const fileInputRef = useRef<HTMLInputElement>(null);

  const uploadOptions = TYPE_OPTIONS.filter((opt) =>
    allowedTypes.includes(opt.value)
  );

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > MAX_FILE_SIZE) {
      setError(`Arquivo excede o limite de ${MAX_FILE_SIZE / 1024 / 1024} MB.`);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    setIsUploading(true);
    setError(null);
    try {
      const newAttachment = await uploadAttachment(requestId, file, type);
      setAttachments((prev) => [newAttachment, ...prev]);
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch {
      setError("Erro ao enviar arquivo. Tente novamente.");
    } finally {
      setIsUploading(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteAttachment(id);
      setAttachments((prev) => prev.filter((a) => a.id !== id));
    } catch {
      setError("Erro ao excluir anexo. Tente novamente.");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
          Anexos
        </h4>

        <div className="flex items-center gap-2">
          {canEdit && (
            <>
              {uploadOptions.length > 1 && (
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as AttachmentType)}
                  className="bg-zinc-800 text-zinc-300 text-xs rounded-lg px-2 py-1.5 border border-zinc-700"
                >
                  {uploadOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              )}

              <Button
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                isLoading={isUploading}
              >
                <Upload size={14} />
                <span className="hidden sm:inline">Enviar imagem</span>
              </Button>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleUpload}
              />
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-800 border border-red-100 dark:bg-red-950/30 dark:border-red-900/30 dark:text-red-400">
          <WarningCircle size={18} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {attachments.length === 0 && (
        <p className="text-xs text-zinc-500">Nenhum anexo.</p>
      )}

      {SECTIONS.map((section) => {
        const items = attachments.filter((a) => a.type === section.type);

        if (items.length === 0) return null;

        return (
          <div key={section.type} className="space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              {section.label}
            </h4>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {items.map((att) => {
                const isImage = att.mimeType?.startsWith("image/");

                return (
                  <div
                    key={att.id}
                    className="group relative rounded-lg bg-zinc-900 overflow-hidden border border-zinc-800"
                  >
                    {isImage ? (
                      <a href={att.url} target="_blank" rel="noopener noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={att.url}
                          alt={att.originalName}
                          className="w-full aspect-square object-cover"
                        />
                      </a>
                    ) : (
                      <div className="flex items-center justify-center aspect-square bg-zinc-800 p-3">
                        <FileImage size={32} className="text-zinc-500" />
                      </div>
                    )}

                    <div className="p-2">
                      <p className="text-[11px] font-medium text-zinc-200 truncate">
                        {att.originalName}
                      </p>
                      <p className="text-[10px] text-zinc-500">
                        {(att.size / 1024).toFixed(0)} KB
                      </p>
                    </div>

                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => handleDelete(att.id)}
                        className="absolute top-1.5 right-1.5 p-1 rounded-md bg-black/60 text-zinc-400 opacity-0 group-hover:opacity-100 transition-opacity hover:text-red-400"
                      >
                        <Trash size={12} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
