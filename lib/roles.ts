// Papéis da equipe do estabelecimento. Usado no servidor (rotas) e no navegador (abas visíveis).
export type Role = "owner" | "manager" | "staff";
/** orders: pedidos e histórico. manage: entregadores, clientes, cardápio, marca e dados. owner: pagamento, plano e equipe. */
export type Permission = "orders" | "manage" | "owner";

export const roleLabel: Record<Role, string> = { owner: "Dono", manager: "Gerente", staff: "Atendente" };
export const roleHint: Record<Role, string> = {
  owner: "Tudo, inclusive pagamento, plano e equipe.",
  manager: "Pedidos, histórico, entregadores, clientes, cardápio, marca e dados do estabelecimento. Não vê pagamento nem equipe.",
  staff: "Cria e acompanha pedidos e vê o histórico.",
};

const rank: Record<Role, number> = { staff: 1, manager: 2, owner: 3 };
const needed: Record<Permission, number> = { orders: 1, manage: 2, owner: 3 };

export const asRole = (v: unknown): Role => v === "owner" || v === "manager" ? v : "staff";
export const can = (role: unknown, permission: Permission) => (role === "owner" || role === "manager" || role === "staff") && rank[role] >= needed[permission];
