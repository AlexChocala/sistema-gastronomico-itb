-- PIN generado por el sistema: cuenta cuántas veces se cambió el PIN en la última hora.
-- Solo agrega columnas con valor por defecto: no modifica ni borra datos.

-- AlterTable
ALTER TABLE "Usuario" ADD COLUMN     "pinCambios" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "pinCambiosDesde" TIMESTAMP(3);
