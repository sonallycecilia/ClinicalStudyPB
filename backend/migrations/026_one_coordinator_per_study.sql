DO $$
DECLARE
  conflicting_studies TEXT;
BEGIN
  SELECT string_agg(
    format('%s (%s)', id_estudo, coordenadores),
    ', '
  )
  INTO conflicting_studies
  FROM (
    SELECT id_estudo, string_agg(id_coordenador::text, ', ' ORDER BY id_coordenador) AS coordenadores
    FROM estudos_coordenadores
    GROUP BY id_estudo
    HAVING count(*) > 1
  ) conflicts;

  IF conflicting_studies IS NOT NULL THEN
    RAISE EXCEPTION
      'V1 incompatível: estudos com mais de um Coordenador vigente: %',
      conflicting_studies
      USING ERRCODE = '23514',
            HINT = 'Defina manualmente o Coordenador vigente de cada estudo e reaplique a migration. Nenhum vínculo foi removido.';
  END IF;
END $$;

CREATE UNIQUE INDEX estudos_coordenadores_estudo_unico
  ON estudos_coordenadores (id_estudo);
