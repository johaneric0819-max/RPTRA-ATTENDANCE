ALTER TABLE "Employee"
ADD COLUMN "employeeCode" TEXT;

CREATE UNIQUE INDEX "Employee_employeeCode_key"
ON "Employee"("employeeCode");

ALTER TABLE "Employee"
ALTER COLUMN "gender" DROP DEFAULT,
ALTER COLUMN "gender" DROP NOT NULL;
