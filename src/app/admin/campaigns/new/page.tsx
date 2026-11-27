import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { requireStaff } from "@/lib/auth";
import { getCategories } from "@/lib/queries";
import CampaignForm from "@/components/CampaignForm";

export const dynamic = "force-dynamic";

export default async function NewCampaign() {
  const user = await requireStaff();
  const [cats, orgs] = await Promise.all([
    getCategories(),
    db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.role, ["admin", "organizer"])),
  ]);
  return (
    <div className="max-w-3xl">
      <h1 className="mb-6 text-3xl md:text-4xl">Новая закупка</h1>
      <CampaignForm categories={cats} organizers={orgs} isAdmin={user.role === "admin"} />
    </div>
  );
}
