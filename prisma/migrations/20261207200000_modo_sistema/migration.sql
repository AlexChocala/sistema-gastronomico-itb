-- Modo del sistema según el tamaño del equipo. Un negocio que ya existía queda en 'grande',
-- que es como funciona hoy. Solo agrega una columna: no modifica ni borra datos.

-- AlterTable
ALTER TABLE public."Negocio"
ADD COLUMN "modo" VARCHAR(12) NOT NULL DEFAULT 'grande';

ALTER TABLE public."Negocio"
ADD CONSTRAINT "Negocio_modo_check"
CHECK ("modo" IN ('emprendedor', 'chico', 'grande'));
