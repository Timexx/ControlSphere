-- Deleting a scan looks up its packages (foreign key)
CREATE INDEX "VMPackage_scanId_idx" ON "VMPackage"("scanId");
