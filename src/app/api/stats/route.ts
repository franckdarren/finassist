import { handler, monthParam } from "@/lib/api";
import { monthStats } from "@/lib/data";
import { currentMonth } from "@/lib/format";

export const GET = handler(async (req: Request) => {
  const month = monthParam.parse(new URL(req.url).searchParams.get("month") ?? undefined) ?? currentMonth();
  return Response.json(await monthStats(month));
});
