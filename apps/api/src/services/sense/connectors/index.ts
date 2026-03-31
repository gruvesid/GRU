/**
 * Gruveon Sense — Connector registry.
 * Returns the correct connector implementation for a given connector_type.
 */
import { SenseConnectorInterface } from '../connector-interface';
import { CsvConnector } from './csv';
import { RestApiConnector } from './rest-api';
import { SalesforceConnector } from './salesforce';
import { KekaConnector } from './keka';

export function getConnectorInstance(connectorType: string): SenseConnectorInterface {
  switch (connectorType) {
    case 'csv':
      return new CsvConnector();
    case 'rest_api':
    case 'http':
      return new RestApiConnector();
    case 'salesforce':
      return new SalesforceConnector();
    case 'keka':
      return new KekaConnector();
    case 'google_sheets':
      // Phase 2: stub — Google Sheets connector requires OAuth setup
      throw new Error('Google Sheets connector requires OAuth credentials setup. Coming soon.');
    case 'postgresql':
    case 'mysql':
      // Phase 2: stub — requires pg/mysql2 package and connection string
      throw new Error(`${connectorType} connector requires a direct DB connection. Configure via connection string in Phase 2.`);
    case 'mongodb':
      throw new Error('MongoDB connector requires pymongo setup. Coming soon.');
    case 'airtable':
      // Airtable uses REST API — treat as REST API connector with pre-filled config
      return new RestApiConnector();
    default:
      throw new Error(`Unknown connector type: ${connectorType}`);
  }
}

export { CsvConnector, RestApiConnector, SalesforceConnector, KekaConnector };
