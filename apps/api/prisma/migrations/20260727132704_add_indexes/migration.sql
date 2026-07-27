-- CreateIndex
CREATE INDEX "Attachment_requestId_idx" ON "Attachment"("requestId");

-- CreateIndex
CREATE INDEX "Budget_requestId_idx" ON "Budget"("requestId");

-- CreateIndex
CREATE INDEX "Budget_workerId_idx" ON "Budget"("workerId");

-- CreateIndex
CREATE INDEX "Request_condominiumId_idx" ON "Request"("condominiumId");

-- CreateIndex
CREATE INDEX "Request_requesterId_idx" ON "Request"("requesterId");

-- CreateIndex
CREATE INDEX "Request_status_idx" ON "Request"("status");

-- CreateIndex
CREATE INDEX "Request_createdAt_idx" ON "Request"("createdAt");

-- CreateIndex
CREATE INDEX "StatusHistory_requestId_idx" ON "StatusHistory"("requestId");

-- CreateIndex
CREATE INDEX "User_condominiumId_idx" ON "User"("condominiumId");

-- CreateIndex
CREATE INDEX "User_companyId_idx" ON "User"("companyId");
