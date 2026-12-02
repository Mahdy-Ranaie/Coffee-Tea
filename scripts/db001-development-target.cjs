const instance = "c23018\\MYSQL";

/**
 * Renders the ADR-25 development target checks for a SQL batch.
 * The batch throws with the supplied error number for an unsupported version,
 * edition or instance, including absent server metadata.
 * @param {number} errorNumber - Existing script-specific SQL THROW number.
 * @returns {string} SQL guard to place before script-specific operations.
 */
function developmentTargetGuard(errorNumber) {
  // SERVERPROPERTY EditionID values for Developer, Enterprise and Enterprise Core.
  return `IF COALESCE(TRY_CONVERT(int, SERVERPROPERTY('ProductMajorVersion')), 0) <> 16
   OR COALESCE(TRY_CONVERT(bigint, SERVERPROPERTY('EditionID')), 0) NOT IN (-2117995310, 1804890536, 1872460670)
  THROW ${errorNumber}, 'Expected SQL Server 2022 Developer or Enterprise.', 1;
IF COALESCE(CONVERT(nvarchar(128), SERVERPROPERTY('ServerName')), N'') COLLATE Latin1_General_100_CI_AS_SC <> N'${instance}'
  THROW ${errorNumber}, 'Use the approved development instance ${instance}.', 2;`;
}

module.exports = { developmentTargetGuard };
