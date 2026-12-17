export { ApiError, apiGet, apiPatch, apiPost, getApiBaseUrl } from "./client";

export type {
  AuthUser,
  CityEquipmentSummaryRow,
  CityHousingSummaryRow,
  CitySocialSummaryRow,
  CommunePosition,
  CommuneRankingRow,
  DensityType,
  DepartmentRow,
  EquipmentRow,
  HealthResponse,
  IrisSocialSummaryRow,
  LocationRow,
  MapTransactionPoint,
  MissingData,
  OpportunityScoreRow,
  ScoreWeights,
  RegionRow,
  SalesPeriod,
  SearchPreferences,
  TransactionRow,
  TransactionSummary,
} from "./types";

export { fetchEquipment } from "./equipment";
export { fetchHealth } from "./health";
export {
  fetchDepartment,
  fetchLocation,
  listDepartments,
  listLocations,
  listLocationsByDepartment,
  listAllLocationsByDepartment,
  listRegions,
  resolveLocationForDepartment,
  searchLocations,
} from "./locations";
export {
  fetchCityEquipmentSummary,
  fetchCityHousingSummary,
  fetchCitySocialSummary,
  fetchCitySocialSummaryCount,
  fetchIrisSocialSummary,
  fetchOpportunityScore,
  fetchCommunePosition,
  fetchCommuneRanking,
  fetchCommuneRankingCount,
  fetchSalesPeriod,
  fetchTransactionSummary,
} from "./stats";
export { fetchTransactions } from "./transactions";
export { fetchMapTransactions } from "./map";
export {
  fetchCurrentUser,
  loginUser,
  startGuestSession,
  logoutUser,
  registerUser,
  saveUserPreferences,
  updateUserSettings,
} from "./auth";
