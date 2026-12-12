export const DEFAULT_CATEGORIES: {
  name: string;
  icon: string;
  color: string;
  kind: "expense" | "income";
}[] = [
  { name: "Alimentation", icon: "🛒", color: "#16a34a", kind: "expense" },
  { name: "Transport", icon: "🚕", color: "#2563eb", kind: "expense" },
  { name: "Logement", icon: "🏠", color: "#7c3aed", kind: "expense" },
  { name: "Eau & électricité", icon: "💡", color: "#0891b2", kind: "expense" },
  { name: "Communication", icon: "📱", color: "#0d9488", kind: "expense" },
  { name: "Santé", icon: "💊", color: "#dc2626", kind: "expense" },
  { name: "Famille", icon: "👨‍👩‍👧", color: "#db2777", kind: "expense" },
  { name: "Éducation", icon: "🎓", color: "#4f46e5", kind: "expense" },
  { name: "Loisirs & sorties", icon: "🎉", color: "#ea580c", kind: "expense" },
  { name: "Habillement", icon: "👕", color: "#ca8a04", kind: "expense" },
  { name: "Abonnements", icon: "🔁", color: "#9333ea", kind: "expense" },
  { name: "Divers", icon: "📦", color: "#64748b", kind: "expense" },
  { name: "Salaire", icon: "💼", color: "#059669", kind: "income" },
  { name: "Freelance", icon: "💻", color: "#0284c7", kind: "income" },
  { name: "Autres revenus", icon: "💰", color: "#65a30d", kind: "income" },
];
