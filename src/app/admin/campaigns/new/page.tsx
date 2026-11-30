import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { requireStaff } from "@/lib/auth";
import { getBrandOptions } from "@/lib/brands";
import { getCategories } from "@/lib/queries";
import CampaignForm from "@/components/CampaignForm";

export const dynamic = "force-dynamic";

export default async function NewCampaign() {
  const user = await requireStaff();
  const [cats, orgs, brandOptions] = await Promise.all([
    getCategories(),
    db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.role, ["admin", "organizer"])),
    getBrandOptions(),
  ]);
  return (
    <div className="max-w-3xl">
      <h1 className="mb-6 text-3xl md:text-4xl">Новая закупка</h1>
      <CampaignForm categories={cats} organizers={orgs} brandOptions={brandOptions} isAdmin={user.role === "admin"} />
    </div>
  );
}
