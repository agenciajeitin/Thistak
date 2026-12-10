import React from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";

interface AppRoutePageProps {
  params: Promise<{ id: string }>;
}

export default async function AppRoutePage({ params }: AppRoutePageProps) {
  const { id } = await params;
  return <WorkspaceShell initialRouteAppId={id} />;
}
