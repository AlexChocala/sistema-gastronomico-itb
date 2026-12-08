CREATE TABLE public."RetiroCaja" (
  "idRetiro" SERIAL NOT NULL,
  "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "monto" DOUBLE PRECISION NOT NULL,
  "motivo" VARCHAR(200) NOT NULL,
  "referencia" UUID NOT NULL,
  "idTurno" INTEGER NOT NULL,
  "idUsuario" INTEGER NOT NULL,
  CONSTRAINT "RetiroCaja_pkey" PRIMARY KEY ("idRetiro"),
  CONSTRAINT "RetiroCaja_monto_check" CHECK ("monto" > 0 AND "monto" <= 100000000 AND "monto"::numeric = round("monto"::numeric, 2)),
  CONSTRAINT "RetiroCaja_motivo_check" CHECK (char_length(btrim("motivo")) BETWEEN 3 AND 200),
  CONSTRAINT "RetiroCaja_idTurno_fkey" FOREIGN KEY ("idTurno") REFERENCES public."TurnoCaja"("idTurno") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "RetiroCaja_idUsuario_fkey" FOREIGN KEY ("idUsuario") REFERENCES public."Usuario"("idUsuario") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "RetiroCaja_referencia_key" ON public."RetiroCaja"("referencia");
CREATE INDEX "RetiroCaja_idTurno_fecha_idx" ON public."RetiroCaja"("idTurno", "fecha");
