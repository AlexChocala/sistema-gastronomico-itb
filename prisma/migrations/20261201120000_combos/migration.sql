-- Combos: un producto con partes ("Papas", "Bebidas", "Sabores"), lo que se puede elegir en
-- cada una y lo que se eligió en cada pedido. Solo crea tablas nuevas: no modifica ni borra
-- las existentes ni sus datos.

-- CreateTable
CREATE TABLE "ComboGrupo" (
    "idGrupo" SERIAL NOT NULL,
    "nombre" VARCHAR(60) NOT NULL,
    "cantidad" INTEGER NOT NULL DEFAULT 1,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "idCombo" INTEGER NOT NULL,

    CONSTRAINT "ComboGrupo_pkey" PRIMARY KEY ("idGrupo")
);

-- CreateTable
CREATE TABLE "ComboOpcion" (
    "idOpcion" SERIAL NOT NULL,
    "recargo" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "predeterminada" BOOLEAN NOT NULL DEFAULT false,
    "idGrupo" INTEGER NOT NULL,
    "idProducto" INTEGER NOT NULL,
    "idVariacion" INTEGER,

    CONSTRAINT "ComboOpcion_pkey" PRIMARY KEY ("idOpcion")
);

-- CreateTable
CREATE TABLE "DetallePedidoComponente" (
    "idComponente" SERIAL NOT NULL,
    "nombreGrupo" VARCHAR(60) NOT NULL,
    "cantidad" INTEGER NOT NULL,
    "recargoAplicado" DOUBLE PRECISION NOT NULL,
    "idDetalle" INTEGER NOT NULL,
    "idProducto" INTEGER NOT NULL,
    "idVariacion" INTEGER,

    CONSTRAINT "DetallePedidoComponente_pkey" PRIMARY KEY ("idComponente")
);

-- CreateIndex
CREATE INDEX "ComboGrupo_idCombo_idx" ON "ComboGrupo"("idCombo");

-- CreateIndex
CREATE INDEX "ComboOpcion_idGrupo_idx" ON "ComboOpcion"("idGrupo");

-- CreateIndex
CREATE INDEX "ComboOpcion_idProducto_idx" ON "ComboOpcion"("idProducto");

-- CreateIndex
CREATE INDEX "DetallePedidoComponente_idDetalle_idx" ON "DetallePedidoComponente"("idDetalle");

-- CreateIndex
CREATE INDEX "DetallePedidoComponente_idProducto_idx" ON "DetallePedidoComponente"("idProducto");

-- AddForeignKey
ALTER TABLE "ComboGrupo" ADD CONSTRAINT "ComboGrupo_idCombo_fkey" FOREIGN KEY ("idCombo") REFERENCES "Producto"("idProducto") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComboOpcion" ADD CONSTRAINT "ComboOpcion_idGrupo_fkey" FOREIGN KEY ("idGrupo") REFERENCES "ComboGrupo"("idGrupo") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComboOpcion" ADD CONSTRAINT "ComboOpcion_idProducto_fkey" FOREIGN KEY ("idProducto") REFERENCES "Producto"("idProducto") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComboOpcion" ADD CONSTRAINT "ComboOpcion_idVariacion_fkey" FOREIGN KEY ("idVariacion") REFERENCES "Variacion"("idVariacion") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DetallePedidoComponente" ADD CONSTRAINT "DetallePedidoComponente_idDetalle_fkey" FOREIGN KEY ("idDetalle") REFERENCES "DetallePedido"("idDetalle") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DetallePedidoComponente" ADD CONSTRAINT "DetallePedidoComponente_idProducto_fkey" FOREIGN KEY ("idProducto") REFERENCES "Producto"("idProducto") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DetallePedidoComponente" ADD CONSTRAINT "DetallePedidoComponente_idVariacion_fkey" FOREIGN KEY ("idVariacion") REFERENCES "Variacion"("idVariacion") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Valores imposibles: se rechazan también en la base.
ALTER TABLE "ComboGrupo" ADD CONSTRAINT "ComboGrupo_cantidad_positiva" CHECK ("cantidad" > 0);
ALTER TABLE "ComboOpcion" ADD CONSTRAINT "ComboOpcion_recargo_no_negativo" CHECK ("recargo" >= 0);
ALTER TABLE "DetallePedidoComponente" ADD CONSTRAINT "DetallePedidoComponente_valores" CHECK ("cantidad" > 0 AND "recargoAplicado" >= 0);

-- El acceso se realiza desde el servidor con Prisma, nunca desde la API pública.
ALTER TABLE "ComboGrupo" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ComboOpcion" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DetallePedidoComponente" ENABLE ROW LEVEL SECURITY;
