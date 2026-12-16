# Orkestria OS — Plataforma (Fase 1)

Aplicativo único com uma área para cada papel:

| Endereço | Quem usa |
|---|---|
| `/entrar` | Todos (login e cadastro de empresa ou motorista) |
| `/cliente` | Empresas clientes: pedidos e acompanhamento |
| `/motorista` | Motoristas parceiros: cadastro e, depois, rota do dia |
| `/torre` | Equipe Orkestria (papéis operação e admin) |

- Banco, login e regras de acesso: Supabase (projeto `orkestria`, região São Paulo).
- Migrações aplicadas: `supabase/migrations/`.
- A chave em `src/lib/supabase.ts` é a publicável: o acesso aos dados é controlado pelas regras (RLS) no banco.

```
npm install
npm run dev
```
