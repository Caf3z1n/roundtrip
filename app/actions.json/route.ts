import { headers, options, rules } from "@/lib/action";
export const GET = () => Response.json(rules, { headers });
export const OPTIONS = options;
