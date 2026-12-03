INSERT INTO "Vendedor" ("empresaId", "nome", "email", "ativo", "updatedAt")
SELECT DISTINCT ON (u."empresaId", LOWER(u."email"))
  u."empresaId", u."nome", LOWER(u."email"), u."ativo", NOW()
FROM "Usuario" u
JOIN "Empresa" e ON e."empresaid" = u."empresaId"
WHERE e."configuracaoSistema" ->> 'perfil' = 'QAP'
  AND u."role" = 'VENDEDOR'
  AND NOT EXISTS (
    SELECT 1 FROM "Vendedor" v
    WHERE v."empresaId" = u."empresaId" AND LOWER(v."email") = LOWER(u."email")
  )
ORDER BY u."empresaId", LOWER(u."email"), u."ativo" DESC, u."usuarioid";
