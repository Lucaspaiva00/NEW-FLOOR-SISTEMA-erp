CREATE TABLE "BoletoSantander" (
    "notaId" INTEGER NOT NULL,
    "workspace" TEXT NOT NULL,
    "convenio" TEXT NOT NULL,
    "nossoNumero" TEXT NOT NULL,
    "emissao" TEXT NOT NULL,
    "vencimento" TEXT NOT NULL,
    "valor" DECIMAL(14,2) NOT NULL,
    "linhaDigitavel" TEXT,
    "codigoBarras" TEXT,
    CONSTRAINT "BoletoSantander_pkey" PRIMARY KEY ("notaId"),
    CONSTRAINT "BoletoSantander_notaId_fkey" FOREIGN KEY ("notaId") REFERENCES "NotaFiscal"("notafiscalid") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "BoletoSantander_convenio_nossoNumero_key" ON "BoletoSantander"("convenio", "nossoNumero");
