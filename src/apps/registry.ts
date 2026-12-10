"use client";

import type { WorkspaceAppDefinition } from "@/lib/types";

/**
 * Registro central de apps do ambiente de testes (branch dev).
 * Começa vazio para construirmos cada app e recurso passo a passo.
 */
export const APPS_REGISTRY: WorkspaceAppDefinition[] = [];
