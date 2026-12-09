-- "Todos al mismo precio" en una parte surtida del combo. Solo agrega la columna: las
-- partes que ya existen quedan igual (false = se cobra la diferencia, como hasta ahora).
ALTER TABLE "ComboGrupo" ADD COLUMN "sinRecargo" BOOLEAN NOT NULL DEFAULT false;
