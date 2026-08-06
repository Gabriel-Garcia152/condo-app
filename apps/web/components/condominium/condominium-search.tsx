"use client";

import { useEffect, useRef, useState } from "react";
import { MagnifyingGlass, X, MapPin, Buildings } from "@phosphor-icons/react";
import type { ICondominium } from "@condo-app/shared-types";
import { searchCondominiums } from "@/services/condominium";
import { Input } from "@/components/ui/input";

interface CondominiumSearchProps {
  onSelect: (condominium: ICondominium | null) => void;
  error?: string;
}

export function CondominiumSearch({ onSelect, error }: CondominiumSearchProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ICondominium[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (query.trim().length < 3) return;

    const timer = setTimeout(async () => {
      setIsLoading(true);
      try {
        const data = await searchCondominiums(query.trim());
        setResults(data);
        setOpen(data.length > 0);
      } catch {
        setResults([]);
        setOpen(false);
      } finally {
        setIsLoading(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSelect = (condominium: ICondominium) => {
    setQuery(condominium.name);
    setResults([]);
    setOpen(false);
    onSelect(condominium);
  };

  const handleClear = () => {
    setQuery("");
    setResults([]);
    setOpen(false);
    onSelect(null);
  };

  return (
    <div className="relative" ref={containerRef}>
      <Input
        label="Condomínio"
        name="condominiumSearch"
        type="text"
        placeholder="Digite o nome ou endereço do condomínio"
        required={false}
        value={query}
        onChange={(e) => {
          const value = e.target.value;
          setQuery(value);
          if (value.trim().length < 3) {
            setResults([]);
            setOpen(false);
          }
          onSelect(null);
        }}
        className="pl-10 pr-10"
        error={error}
      />
      <div className="absolute left-3.5 top-[38px] text-zinc-400 pointer-events-none">
        <Buildings size={18} />
      </div>
      {query ? (
        <button
          type="button"
          onClick={handleClear}
          className="absolute right-3 top-[38px] text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
        >
          <X size={18} />
        </button>
      ) : null}

      {open && (
        <ul className="absolute z-20 mt-2 w-full overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-zinc-950">
          {isLoading ? (
            <li className="flex items-center gap-2 px-4 py-3 text-sm text-zinc-500">
              <MagnifyingGlass size={16} className="animate-pulse" />
              Buscando...
            </li>
          ) : (
            results.map((condominium) => (
              <li key={condominium.id}>
                <button
                  type="button"
                  onClick={() => handleSelect(condominium)}
                  className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-zinc-50 dark:hover:bg-zinc-900 cursor-pointer"
                >
                  <span className="mt-0.5 shrink-0 text-zinc-400">
                    <Buildings size={16} />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-zinc-900 dark:text-zinc-50">
                      {condominium.name}
                    </span>
                    <span className="block truncate text-xs text-zinc-500 flex items-center gap-1">
                      <MapPin size={12} className="shrink-0" />
                      {condominium.address}
                    </span>
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
