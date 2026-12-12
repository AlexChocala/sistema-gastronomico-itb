-- Los PIN anteriores conservan su HMAC y siguen funcionando.
-- La copia cifrada se guarda al generar uno nuevo, para permitir su consulta protegida.
ALTER TABLE "Usuario" ADD COLUMN "pinCifrado" TEXT;
