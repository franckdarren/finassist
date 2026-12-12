import { handler, monthParam } from "@/lib/api";
import { getSettings, monthStats } from "@/lib/data";
import { currentMonth } from "@/lib/format";

export const GET = handler(async (req: Request) => {
  const month =
    monthParam.parse(new URL(req.url).searchParams.get("month") ?? undefined) ?? currentMonth((await getSettings()).monthStartDay);
  return Response.json(await monthStats(month));
});
