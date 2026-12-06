-- Aclaración propia de cada producto de un pedido ("sin cebolla") y, por categoría, si se
-- puede escribir. Solo agrega columnas: los datos existentes no cambian.
ALTER TABLE "DetallePedido" ADD COLUMN "aclaracion" VARCHAR(100);

ALTER TABLE "Categoria" ADD COLUMN "permiteAclaraciones" BOOLEAN NOT NULL DEFAULT true;
