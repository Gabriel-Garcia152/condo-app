"use client";

import { useState } from "react";
import type { ICompany } from "@condo-app/shared-types";
import { updateCompany } from "@/services/companies";
import { getUpdateCompanyErrorMessage } from "@/lib/error-handler";
import { formatCnpj, onlyDigits } from "@/lib/cnpj";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { WarningCircle } from "@phosphor-icons/react";

interface CompanyEditDialogProps {
  company: ICompany;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: (updated: ICompany) => void;
}

/**
 * Dialog controlado, montado pela lista (padrão do `CondominiumEditDialog`):
 * o form só existe enquanto `open`, então trocar de empresa reabre limpo sem
 * efeito que reescreva os campos, e o `key` garante estado novo por id.
 *
 * Diferente do condomínio, não há fetch de detalhes: `GET /companies` é a
 * rota de admin e já devolve o CNPJ, então o form nasce preenchido do item da
 * lista.
 */
export function CompanyEditDialog({
  company,
  open,
  onOpenChange,
  onSaved,
}: CompanyEditDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {open ? (
          <EditCompanyForm
            key={company.id}
            company={company}
            onSaved={onSaved}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function EditCompanyForm({
  company,
  onSaved,
  onClose,
}: {
  company: ICompany;
  onSaved: (updated: ICompany) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(company.name);
  const [cnpj, setCnpj] = useState(formatCnpj(company.cnpj));
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    cnpj?: string;
  }>({});
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const errors: typeof fieldErrors = {};
    if (name.trim().length < 3) errors.name = "Informe o nome da empresa.";
    if (onlyDigits(cnpj).length !== 14)
      errors.cnpj = "CNPJ deve ter 14 dígitos.";
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsSaving(true);
    try {
      const updated = await updateCompany(company.id, {
        name: name.trim(),
        cnpj: onlyDigits(cnpj),
      });
      onSaved(updated);
      onClose();
    } catch (err: unknown) {
      setFormError(getUpdateCompanyErrorMessage(err));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>Editar empresa</DialogTitle>
        <DialogDescription>
          Altere o nome ou o CNPJ. Os vínculos dos prestadores com a empresa não
          são afetados.
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <div className="flex items-center gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-800 border border-red-100 dark:bg-red-950/30 dark:border-red-900/30 dark:text-red-400">
            <WarningCircle size={16} className="shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <Input
          label="Nome"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (fieldErrors.name)
              setFieldErrors((prev) => ({ ...prev, name: undefined }));
          }}
          placeholder="Ex.: Alfa Manutenção"
          disabled={isSaving}
          error={fieldErrors.name}
        />

        <Input
          label="CNPJ"
          value={cnpj}
          onChange={(e) => {
            setCnpj(formatCnpj(e.target.value));
            if (fieldErrors.cnpj)
              setFieldErrors((prev) => ({ ...prev, cnpj: undefined }));
          }}
          placeholder="00.000.000/0000-00"
          inputMode="numeric"
          disabled={isSaving}
          error={fieldErrors.cnpj}
        />

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            disabled={isSaving}
          >
            Cancelar
          </Button>
          <Button type="submit" size="sm" isLoading={isSaving}>
            Salvar
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}