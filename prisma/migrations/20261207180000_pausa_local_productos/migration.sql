-- Conserva todas las asignaciones existentes. Ningún producto empieza pausado.
ALTER TABLE public."SucursalProducto"
ADD COLUMN "pausadoLocal" BOOLEAN NOT NULL DEFAULT false;
