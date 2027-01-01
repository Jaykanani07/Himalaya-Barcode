"use client";

import { AccessDenied } from "@/components/AccessDenied";
import { ProtectedLayout } from "@/components/ProtectedLayout";
import { WorkspacesPanel } from "@/components/WorkspacesPanel";
import { useAuth } from "@/context/AuthContext";

function WorkspacesRouteContent() {
  const { isSuperAdmin } = useAuth();
  if (!isSuperAdmin) return <AccessDenied />;
  return <WorkspacesPanel />;
}

export default function WorkspacesPage() {
  return (
    <ProtectedLayout allowWithoutWorkspace>
      <WorkspacesRouteContent />
    </ProtectedLayout>
  );
}

