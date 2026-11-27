import { handle, json } from "@/lib/http";
import { uploadStatus } from "@/lib/uploads/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { id } = await params;
    const secret = new URL(req.url).searchParams.get("secret") ?? "";
    return json(await uploadStatus(id, secret));
  });
}
