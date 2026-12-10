export const API = process.env.NEXT_PUBLIC_API;
export async function getItem(id: string){ return fetch(`${API}/api/items/${id}`); }
export async function createUser(){ return fetch(`${API}/api/users`, { method: 'POST' }); }
