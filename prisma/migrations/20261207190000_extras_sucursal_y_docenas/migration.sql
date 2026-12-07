-- Extras agotados por sucursal y partes de combo que toman toda una categoría (docenas).
-- Solo agrega una tabla y una columna que acepta vacío: no cambia ni borra datos.

-- AlterTable
ALTER TABLE "ComboGrupo" ADD COLUMN     "idCategoria" INTEGER;

-- CreateTable
CREATE TABLE "SucursalExtraAgotado" (
    "idExtraAgotado" SERIAL NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "idSucursal" INTEGER NOT NULL,
    "idExtra" INTEGER NOT NULL,
    "idProducto" INTEGER,

    CONSTRAINT "SucursalExtraAgotado_pkey" PRIMARY KEY ("idExtraAgotado")
);

-- CreateIndex
CREATE INDEX "SucursalExtraAgotado_idSucursal_idExtra_idx" ON "SucursalExtraAgotado"("idSucursal", "idExtra");

-- AddForeignKey
ALTER TABLE "ComboGrupo" ADD CONSTRAINT "ComboGrupo_idCategoria_fkey" FOREIGN KEY ("idCategoria") REFERENCES "Categoria"("idCategoria") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SucursalExtraAgotado" ADD CONSTRAINT "SucursalExtraAgotado_idSucursal_fkey" FOREIGN KEY ("idSucursal") REFERENCES "Sucursal"("idSucursal") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SucursalExtraAgotado" ADD CONSTRAINT "SucursalExtraAgotado_idExtra_fkey" FOREIGN KEY ("idExtra") REFERENCES "Extra"("idExtra") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SucursalExtraAgotado" ADD CONSTRAINT "SucursalExtraAgotado_idProducto_fkey" FOREIGN KEY ("idProducto") REFERENCES "Producto"("idProducto") ON DELETE CASCADE ON UPDATE CASCADE;


-- Un mismo agotado no se registra dos veces (con y sin producto se controlan por separado).
CREATE UNIQUE INDEX "SucursalExtraAgotado_general_key" ON "SucursalExtraAgotado"("idSucursal", "idExtra") WHERE "idProducto" IS NULL;
CREATE UNIQUE INDEX "SucursalExtraAgotado_producto_key" ON "SucursalExtraAgotado"("idSucursal", "idExtra", "idProducto") WHERE "idProducto" IS NOT NULL;

-- El acceso se realiza desde el servidor con Prisma, nunca desde la API pública.
ALTER TABLE "SucursalExtraAgotado" ENABLE ROW LEVEL SECURITY;
