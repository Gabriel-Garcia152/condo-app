"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CondominiumRole,
  GlobalRole,
  RequestStatus,
} from "@condo-app/shared-types";
import type { IRating, IRequest } from "@condo-app/shared-types";
import { createRating, getRating } from "@/services/ratings";
import { getErrorMessage } from "@/lib/error-handler";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Star, WarningCircle } from "@phosphor-icons/react";

const RATING_MESSAGES: Record<number, string> = {
  400: "Só é possível avaliar após a conclusão do serviço.",
  403: "Somente o morador solicitante ou o síndico podem avaliar.",
  409: "Esta solicitação já foi avaliada — a primeira avaliação vale.",
};

function formatDate(date: Date | string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(date));
}

/**
 * Avaliação pós-`COMPLETED` (WORKER_FLOW — decisão 6, Q2).
 *
 * 1 por solicitação: o backend devolve 409 se já existir nota, então quem
 * perdeu a corrida vê o aviso de "já avaliada" em vez de um formulário.
 */
export function RatingSection({
  request,
  userRole,
  userId,
  onChanged,
}: {
  request: IRequest;
  userRole: string;
  userId?: string;
  onChanged?: () => void;
}) {
  const [rating, setRating] = useState<IRating | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [score, setScore] = useState(0);
  const [hoverScore, setHoverScore] = useState(0);
  const [comment, setComment] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setRating(await getRating(request.id));
      setError(null);
    } catch {
      // Seção auxiliar: erro fica silencioso até a próxima ação.
    } finally {
      setIsLoaded(true);
    }
  }, [request.id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  const isSyndic = userRole === CondominiumRole.SYNDIC;
  const isRequester =
    userRole === CondominiumRole.RESIDENT && request.requesterId === userId;
  const canRate =
    (isSyndic || isRequester) && request.status === RequestStatus.COMPLETED;
  const isAssignedWorker =
    userRole === GlobalRole.WORKER &&
    request.assignedWorkerId === userId;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (score < 1) {
      setError("Escolha de 1 a 5 estrelas.");
      return;
    }
    setError(null);
    setIsSaving(true);
    try {
      await createRating(request.id, {
        score,
        comment: comment.trim() || undefined,
      });
      setScore(0);
      setComment("");
      await refresh();
      onChanged?.();
    } catch (err: unknown) {
      setError(getErrorMessage(err, RATING_MESSAGES));
      await refresh();
    } finally {
      setIsSaving(false);
    }
  };

  if (!isLoaded) return null;
  if (!rating && request.status !== RequestStatus.COMPLETED) return null;
  if (!rating && !canRate && !isAssignedWorker) return null;

  const displayScore = hoverScore || score;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <Star size={18} weight="fill" className="text-amber-500" />
          Avaliação do serviço
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-4">
        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900/30 dark:bg-red-950/30 dark:text-red-400">
            <WarningCircle size={18} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {rating ? (
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <div className="flex gap-0.5">
                {[1, 2, 3, 4, 5].map((value) => (
                  <Star
                    key={value}
                    size={20}
                    weight={value <= rating.score ? "fill" : "regular"}
                    className={
                      value <= rating.score
                        ? "text-amber-500"
                        : "text-zinc-300 dark:text-zinc-600"
                    }
                  />
                ))}
              </div>
              <span className="text-sm font-semibold">{rating.score}/5</span>
            </div>

            {rating.comment && (
              <p className="whitespace-pre-wrap text-sm text-zinc-600 dark:text-zinc-400">
                {rating.comment}
              </p>
            )}

            <p className="text-xs text-muted-foreground">
              {rating.authorRole === CondominiumRole.SYNDIC
                ? "Avaliado pelo síndico"
                : "Avaliado pelo solicitante"}
              {" • "}
              {formatDate(rating.createdAt)}
            </p>
          </div>
        ) : canRate ? (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Nota
              </span>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-label={`Nota ${value}`}
                    disabled={isSaving}
                    onMouseEnter={() => setHoverScore(value)}
                    onMouseLeave={() => setHoverScore(0)}
                    onClick={() => setScore(value)}
                    className="cursor-pointer transition-transform hover:scale-110 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Star
                      size={28}
                      weight={value <= displayScore ? "fill" : "regular"}
                      className={
                        value <= displayScore
                          ? "text-amber-500"
                          : "text-zinc-300 dark:text-zinc-600"
                      }
                    />
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1.5 w-full">
              <label
                htmlFor="rating-comment"
                className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
              >
                Comentário (opcional)
              </label>
              <textarea
                id="rating-comment"
                placeholder="Como foi o serviço?"
                disabled={isSaving}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                rows={3}
                className="flex w-full rounded-lg border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-900 transition-all placeholder:text-zinc-400 focus:outline-hidden focus:border-blue-500 focus:ring-1 focus:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50 resize-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50 dark:placeholder:text-zinc-600 dark:focus:border-blue-500 dark:focus:ring-blue-500"
              />
            </div>

            <Button type="submit" size="sm" isLoading={isSaving}>
              Enviar avaliação
            </Button>
          </form>
        ) : isAssignedWorker ? (
          <p className="text-sm text-muted-foreground">
            Esta solicitação ainda não foi avaliada.
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            Esta solicitação já foi avaliada.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
