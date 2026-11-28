/** Single source of truth for vertical colours. Works on white and near-black. */
export const VERTICALS = [
  "Finance",
  "iGaming",
  "E-commerce",
  "Gaming",
  "Food & Delivery",
  "Travel & Mobility",
  "Entertainment",
  "Social & Dating",
  "Utilities",
  "Health & Fitness",
  "Education",
  "Other",
] as const;

export const VERTICAL_COLORS: Record<string, string> = {
  Finance: "#84CC16",
  iGaming: "#8B5CF6",
  "E-commerce": "#3B82F6",
  Gaming: "#F59E0B",
  "Food & Delivery": "#F43F5E",
  "Travel & Mobility": "#14B8A6",
  Entertainment: "#D946EF",
  "Social & Dating": "#F97316",
  Utilities: "#78716C",
  "Health & Fitness": "#059669",
  Education: "#94A3B8",
  Other: "#A8A29E",
};

export function verticalColor(v: string): string {
  return VERTICAL_COLORS[v] ?? "#A8A29E";
}
