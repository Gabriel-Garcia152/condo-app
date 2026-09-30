"use client";

import { useEffect, useState } from "react";
import type { ICondominium, ICondominiumDetails } from "@condo-app/shared-types";
import {
  getCondominiumDetails,
  updateCondominium,
} from "@/services/condominium";
import { getUpdateCondominiumErrorMessage } from "@/lib/error-handler";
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

interface CondominiumEditDialogProps {
  condominium: ICondominium;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: (updated: ICondominiumDetails) => void;
}

/**
 * Dialog controlado, montado pela lista (padrão do `UserPermissionsDialog`):
 * o form só existe enquanto `open`, então trocar de condomínio reabre limpo sem
 * efeito que reescreva os campos, e o `key` garante estado novo por id.
 */
export function CondominiumEditDialog({
  condominium,
  open,
  onOpenChange,
  onSaved,
}: CondominiumEditDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {open ? (
          <EditCondominiumForm
            key={condominium.id}
            condominium={condominium}
            onSaved={onSaved}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function EditCondominiumForm({
  condominium,
  onSaved,
  onClose,
}: {
  condominium: ICondominium;
  onSaved: (updated: ICondominiumDetails) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(condominium.name);
  const [cnpj, setCnpj] = useState("");
  const [address, setAddress] = useState(condominium.address);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    cnpj?: string;
    address?: string;
  }>({});
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // O CNPJ vem do endpoint autenticado de detalhes, não da lista: `GET
  // /condominium` é público e por isso não devolve o documento.
  useEffect(() => {
    let cancelled = false;
    getCondominiumDetails(condominium.id)
      .then((details) => {
        if (cancelled) return;
        setName(details.name);
        setCnpj(formatCnpj(details.cnpj));
        setAddress(details.address);
      })
      .catch(() => {
        if (!cancelled) {
          setLoadError("Não foi possível carregar os dados do condomínio.");
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [condominium.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const errors: typeof fieldErrors = {};
    if (name.trim().length < 3) errors.name = "Informe o nome do condomínio.";
    if (onlyDigits(cnpj).length !== 14)
      errors.cnpj = "CNPJ deve ter 14 dígitos.";
    if (!address.trim()) errors.address = "Informe o endereço.";
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsSaving(true);
    try {
      const updated = await updateCondominium(condominium.id, {
        name: name.trim(),
        cnpj: onlyDigits(cnpj),
        address: address.trim(),
      });
      onSaved(updated);
      onClose();
    } catch (err: unknown) {
      setFormError(getUpdateCondominiumErrorMessage(err));
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <p className="py-6 text-center text-sm text-muted-foreground">
        Carregando dados do condomínio...
      </p>
    );
  }

  if (loadError) {
    return (
      <>
        <div className="flex items-center gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-800 border border-red-100 dark:bg-red-950/30 dark:border-red-900/30 dark:text-red-400">
          <WarningCircle size={16} className="shrink-0" />
          <span>{loadError}</span>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Fechar
          </Button>
        </DialogFooter>
      </>
    );
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Editar condomínio</DialogTitle>
        <DialogDescription>
          Altere o nome, o CNPJ ou o endereço. As solicitações e vínculos do
          condomínio não são afetados.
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
          placeholder="Ex.: Condomínio Jardim das Flores"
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

        <Input
          label="Endereço"
          value={address}
          onChange={(e) => {
            setAddress(e.target.value);
            if (fieldErrors.address)
              setFieldErrors((prev) => ({ ...prev, address: undefined }));
          }}
          placeholder="Rua, número, bairro, cidade"
          disabled={isSaving}
          error={fieldErrors.address}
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
