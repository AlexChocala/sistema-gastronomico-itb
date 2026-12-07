-- Los combos existentes conservan su cantidad exacta hasta que el admin habilite combinar.
ALTER TABLE public."ComboGrupo"
ADD COLUMN "permiteCombinar" BOOLEAN NOT NULL DEFAULT false;

-- Combinar permite una unidad por producto; las cantidades fijas conservan sus reglas.
ALTER TABLE public."ComboGrupo"
ADD CONSTRAINT "ComboGrupo_combinar_cantidad_check"
CHECK (NOT "permiteCombinar" OR "cantidad" = 1);
