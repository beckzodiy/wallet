"use client";

import { makeStaffAdminAction, removeStaffAdminAction } from "@/app/staff-actions";
import { ConfirmAction } from "./ui";

export function AdminAccess({ staffId, staffName, username, isAdmin }: { staffId: string; staffName: string; username: string | null; isAdmin: boolean }) {
  return (
    <section className="card mb-4 flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 className="font-semibold">Admin {isAdmin && <span className="chip ml-1 bg-brand/15 text-brand">Admin</span>}</h2>
        <p className="text-xs text-muted">
          {isAdmin
            ? <>Can see and manage everything in this workspace. Signs in at <span className="text-ink">/login</span> with username <b className="text-ink">{username}</b> and their staff password.</>
            : username
              ? `Make ${staffName} an admin to let them see and manage everything here, including supplies, staff and admins.`
              : `Give ${staffName} a login above first, then you can make them an admin.`}
        </p>
      </div>
      {isAdmin ? (
        <ConfirmAction action={removeStaffAdminAction} fields={{ staffId }} className="btn-danger shrink-0 px-3"
          confirmText={`Remove admin from ${staffName}? They'll be signed out of the admin side. Their staff login stays.`}>Remove admin</ConfirmAction>
      ) : username ? (
        <ConfirmAction action={makeStaffAdminAction} fields={{ staffId }} className="btn-primary shrink-0 px-3"
          confirmText={`Make ${staffName} an admin? They'll see and manage everything in this workspace, and can add or remove admins.`}>Make admin</ConfirmAction>
      ) : null}
    </section>
  );
}
