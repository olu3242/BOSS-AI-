import Link from "next/link";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { apiClient, type VendorRelationship } from "../../src/lib/apiClient";
import { requireActiveTenant } from "../../src/server/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Business Network" };

async function mutate(form: FormData) {
  "use server";
  const tenant = await requireActiveTenant("/vendors");
  const orgId = tenant.organization.id;
  const token = tenant.accessToken;
  const action = form.get("action");
  const id = String(form.get("id") ?? "");
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuid.test(id)) redirect("/vendors?result=invalid");
  try {
    if (action === "invite") await apiClient.inviteVendor(orgId, token, id);
    else if (action === "accept" || action === "decline") await apiClient.respondToVendor(orgId, token, id, action === "accept");
    else if (action === "revoke") await apiClient.revokeVendor(orgId, token, id);
    else throw new Error("Unknown action");
  } catch {
    redirect("/vendors?result=failed");
  }
  revalidatePath("/vendors");
  redirect("/vendors?result=success");
}

export default async function VendorsPage({ searchParams }: { searchParams: Promise<{ offset?: string; result?: string }> }) {
  const tenant = await requireActiveTenant("/vendors");
  const params = await searchParams;
  const orgId = tenant.organization.id;
  const rawOffset = Number(params.offset ?? 0);
  const offset = Number.isSafeInteger(rawOffset) && rawOffset >= 0 ? rawOffset : 0;
  let rows: VendorRelationship[] = [];
  let unavailable = false;
  try {
    rows = (await apiClient.listVendorRelationships(orgId, tenant.accessToken, offset)).relationships;
  } catch { unavailable = true; }
  return (
    <main className="mx-auto max-w-6xl space-y-6 px-6 py-10">
      <Link href="/dashboard" className="text-sm underline">Back to dashboard</Link>
      <header><h1 className="font-display text-3xl">Business Network</h1><p className="text-text-muted">Manage supplier and buyer relationships for {tenant.organization.name}.</p></header>
      {params.result && <p role="status">{params.result === "success" ? "Relationship updated." : "Unable to complete the request. Check the details and your permissions."}</p>}
      {unavailable ? <p role="alert">Vendor network is unavailable or you do not have permission. <Link href="/vendors">Retry</Link></p> : <>
        <form action={mutate} className="space-y-3 rounded border border-border bg-surface p-4">
          <h2 className="font-semibold">Invite an existing organization</h2>
          <input type="hidden" name="action" value="invite" />
          <label htmlFor="vendor-id" className="block">Vendor organization ID</label>
          <input id="vendor-id" name="id" required className="w-full rounded border border-border bg-surface p-2" />
          <button className="rounded border border-border px-4 py-2" type="submit">Send invitation</button>
        </form>
        <section className="space-y-3">
          <h2 className="font-semibold">Relationships</h2>
          {rows.length === 0 && <p>No relationships on this page.</p>}
          {rows.map(row => <article key={row.id} className="space-y-2 rounded border border-border bg-surface p-4">
            <p>{row.buyer_org_id === orgId ? "Vendor" : "Buyer"}: {row.buyer_org_id === orgId ? row.vendor_org_id : row.buyer_org_id}</p>
            <p>Status: {row.status}</p>
            <form action={mutate} className="flex flex-wrap gap-2">
              <input type="hidden" name="id" value={row.id} />
              {row.status === "pending" && row.vendor_org_id === orgId && <>
                <button name="action" value="accept" className="rounded border border-border px-3 py-2">Accept</button>
                <button name="action" value="decline" className="rounded border border-border px-3 py-2">Decline</button>
              </>}
              {(row.status === "active" || row.status === "pending") && <button name="action" value="revoke" className="rounded border border-border px-3 py-2">Revoke</button>}
            </form>
          </article>)}
          <nav aria-label="Relationship pages" className="flex gap-4">
            {offset > 0 && <Link href={`/vendors?offset=${Math.max(0, offset - 50)}`}>Previous</Link>}
            {rows.length === 50 && <Link href={`/vendors?offset=${offset + 50}`}>Next</Link>}
          </nav>
        </section>
      </>}
    </main>
  );
}
