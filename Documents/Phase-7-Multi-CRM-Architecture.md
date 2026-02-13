# Phase 7: Multi-CRM Migration Architecture

## Document Information
| Property | Value |
|----------|-------|
| Document | Phase 7 - Multi-CRM Migration Platform |
| Version | 1.0 |
| Purpose | Extend application to support multiple target CRMs |
| Targets | Dynamics 365, HubSpot, Zoho, Pipedrive, etc. |

---

## 1. Overview

### Current Architecture (Single Target)
```
Salesforce ──────────────────────► Dynamics 365 (Only)
```

### Enhanced Architecture (Multi-Target)
```
                    ┌─────────────────► Dynamics 365
                    │
                    ├─────────────────► HubSpot
Salesforce ─────────┤
                    ├─────────────────► Zoho CRM
                    │
                    └─────────────────► Pipedrive (etc.)
```

---

## 2. Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                    MULTI-CRM MIGRATION PLATFORM                                  │
├─────────────────────────────────────────────────────────────────────────────────┤
│                                                                                  │
│   ┌─────────────────────────────────────────────────────────────────────────┐   │
│   │                         SOURCE LAYER                                     │   │
│   │                                                                          │   │
│   │   ┌─────────────┐                                                        │   │
│   │   │ Salesforce  │  (Currently supported)                                 │   │
│   │   │ Connector   │                                                        │   │
│   │   └──────┬──────┘                                                        │   │
│   │          │                                                               │   │
│   │   ┌──────┴──────────────────────────────────────────────────────┐       │   │
│   │   │           NORMALIZED METADATA FORMAT                         │       │   │
│   │   │                                                              │       │   │
│   │   │   {                                                          │       │   │
│   │   │     "objects": [...],                                        │       │   │
│   │   │     "fields": [...],                                         │       │   │
│   │   │     "automations": [...],  // Flows, Triggers                │       │   │
│   │   │     "code": [...]          // Apex classes                   │       │   │
│   │   │   }                                                          │       │   │
│   │   │                                                              │       │   │
│   │   └──────┬──────────────────────────────────────────────────────┘       │   │
│   └──────────┼───────────────────────────────────────────────────────────────┘   │
│              │                                                                    │
│              ▼                                                                    │
│   ┌─────────────────────────────────────────────────────────────────────────┐   │
│   │                      TRANSFORMATION LAYER                                │   │
│   │                                                                          │   │
│   │   ┌─────────────────────────────────────────────────────────────────┐   │   │
│   │   │                    TARGET ADAPTER REGISTRY                       │   │   │
│   │   │                                                                  │   │   │
│   │   │   ┌─────────────┐  ┌─────────────┐  ┌─────────────┐             │   │   │
│   │   │   │ Dynamics365 │  │  HubSpot    │  │    Zoho     │             │   │   │
│   │   │   │  Adapter    │  │  Adapter    │  │   Adapter   │             │   │   │
│   │   │   └─────────────┘  └─────────────┘  └─────────────┘             │   │   │
│   │   │                                                                  │   │   │
│   │   │   ┌─────────────┐  ┌─────────────┐  ┌─────────────┐             │   │   │
│   │   │   │  Pipedrive  │  │  Freshsales │  │   Custom    │             │   │   │
│   │   │   │  Adapter    │  │  Adapter    │  │   Adapter   │             │   │   │
│   │   │   └─────────────┘  └─────────────┘  └─────────────┘             │   │   │
│   │   │                                                                  │   │   │
│   │   └─────────────────────────────────────────────────────────────────┘   │   │
│   │                                                                          │   │
│   │   Each Adapter Contains:                                                 │   │
│   │   • Object mappings (Account → Company, Contact → Contact)              │   │
│   │   • Field type mappings                                                  │   │
│   │   • Code conversion rules (if applicable)                               │   │
│   │   • API integration specs                                                │   │
│   │   • Knowledge base documents                                             │   │
│   │                                                                          │   │
│   └─────────────────────────────────────────────────────────────────────────┘   │
│              │                                                                    │
│              ▼                                                                    │
│   ┌─────────────────────────────────────────────────────────────────────────┐   │
│   │                         AI / RAG LAYER                                   │   │
│   │                                                                          │   │
│   │   ┌─────────────────────────────────────────────────────────────────┐   │   │
│   │   │                  TARGET-SPECIFIC KNOWLEDGE                       │   │   │
│   │   │                                                                  │   │   │
│   │   │   ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │   │   │
│   │   │   │ D365 Docs    │  │ HubSpot Docs │  │  Zoho Docs   │          │   │   │
│   │   │   │ (PDFs)       │  │ (PDFs)       │  │  (PDFs)      │          │   │   │
│   │   │   └──────────────┘  └──────────────┘  └──────────────┘          │   │   │
│   │   │                                                                  │   │   │
│   │   │   Each has separate vector collection for RAG                   │   │   │
│   │   │                                                                  │   │   │
│   │   └─────────────────────────────────────────────────────────────────┘   │   │
│   │                                                                          │   │
│   │   System Prompt dynamically includes:                                   │   │
│   │   • Target CRM's object mappings                                        │   │
│   │   • Target CRM's field types                                            │   │
│   │   • Target CRM's code/automation approach                               │   │
│   │                                                                          │   │
│   └─────────────────────────────────────────────────────────────────────────┘   │
│                                                                                  │
└─────────────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Database Schema Changes

### 3.1 Target CRM Configuration

```sql
-- Supported target CRMs
CREATE TABLE target_crms (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    
    -- CRM Info
    name VARCHAR(100) NOT NULL UNIQUE,      -- 'dynamics365', 'hubspot', 'zoho'
    display_name VARCHAR(100) NOT NULL,     -- 'Microsoft Dynamics 365'
    logo_url TEXT,
    description TEXT,
    
    -- Features
    supports_custom_objects BOOLEAN DEFAULT true,
    supports_automation BOOLEAN DEFAULT true,
    supports_code BOOLEAN DEFAULT false,    -- Only D365 has plugins
    
    -- Status
    is_active BOOLEAN DEFAULT true,
    is_beta BOOLEAN DEFAULT false,
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Insert supported CRMs
INSERT INTO target_crms (name, display_name, supports_code, description) VALUES
('dynamics365', 'Microsoft Dynamics 365', true, 'Full migration with C# plugin conversion'),
('hubspot', 'HubSpot CRM', false, 'Objects, fields, and workflow conversion'),
('zoho', 'Zoho CRM', false, 'Objects, fields, and workflow conversion'),
('pipedrive', 'Pipedrive', false, 'Basic object and field migration'),
('freshsales', 'Freshsales', false, 'Objects, fields, and workflow conversion');
```

### 3.2 Target-Specific Object Mappings

```sql
-- Object mappings per target CRM
CREATE TABLE crm_object_mappings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    target_crm_id UUID NOT NULL REFERENCES target_crms(id),
    
    -- Mapping
    salesforce_object VARCHAR(100) NOT NULL,  -- 'Account'
    target_object VARCHAR(100) NOT NULL,      -- 'Company' (HubSpot), 'account' (D365)
    target_object_label VARCHAR(100),
    
    -- Notes
    notes TEXT,
    requires_custom BOOLEAN DEFAULT false,
    
    UNIQUE(target_crm_id, salesforce_object)
);

-- Example mappings
INSERT INTO crm_object_mappings (target_crm_id, salesforce_object, target_object, target_object_label) VALUES
-- Dynamics 365
((SELECT id FROM target_crms WHERE name = 'dynamics365'), 'Account', 'account', 'Account'),
((SELECT id FROM target_crms WHERE name = 'dynamics365'), 'Contact', 'contact', 'Contact'),
((SELECT id FROM target_crms WHERE name = 'dynamics365'), 'Lead', 'lead', 'Lead'),
((SELECT id FROM target_crms WHERE name = 'dynamics365'), 'Opportunity', 'opportunity', 'Opportunity'),
((SELECT id FROM target_crms WHERE name = 'dynamics365'), 'Case', 'incident', 'Case'),

-- HubSpot
((SELECT id FROM target_crms WHERE name = 'hubspot'), 'Account', 'company', 'Company'),
((SELECT id FROM target_crms WHERE name = 'hubspot'), 'Contact', 'contact', 'Contact'),
((SELECT id FROM target_crms WHERE name = 'hubspot'), 'Lead', 'contact', 'Contact (with lifecycle)'),
((SELECT id FROM target_crms WHERE name = 'hubspot'), 'Opportunity', 'deal', 'Deal'),
((SELECT id FROM target_crms WHERE name = 'hubspot'), 'Case', 'ticket', 'Ticket'),

-- Zoho
((SELECT id FROM target_crms WHERE name = 'zoho'), 'Account', 'Accounts', 'Account'),
((SELECT id FROM target_crms WHERE name = 'zoho'), 'Contact', 'Contacts', 'Contact'),
((SELECT id FROM target_crms WHERE name = 'zoho'), 'Lead', 'Leads', 'Lead'),
((SELECT id FROM target_crms WHERE name = 'zoho'), 'Opportunity', 'Deals', 'Deal'),
((SELECT id FROM target_crms WHERE name = 'zoho'), 'Case', 'Cases', 'Case');
```

### 3.3 Target-Specific Field Type Mappings

```sql
-- Field type mappings per target CRM
CREATE TABLE crm_field_type_mappings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    target_crm_id UUID NOT NULL REFERENCES target_crms(id),
    
    -- Mapping
    salesforce_type VARCHAR(100) NOT NULL,  -- 'picklist'
    target_type VARCHAR(100) NOT NULL,      -- 'enumeration' (HubSpot)
    
    -- Conversion notes
    notes TEXT,
    
    UNIQUE(target_crm_id, salesforce_type)
);
```

### 3.4 Update Salesforce Orgs Table

```sql
-- Add target CRM selection to orgs
ALTER TABLE salesforce_orgs 
ADD COLUMN target_crm_id UUID REFERENCES target_crms(id);

-- Default to Dynamics 365 for existing orgs
UPDATE salesforce_orgs 
SET target_crm_id = (SELECT id FROM target_crms WHERE name = 'dynamics365');
```

---

## 4. Target CRM Adapters (Python)

### 4.1 Base Adapter Interface

```python
# apps/ai-service/app/adapters/base.py

from abc import ABC, abstractmethod
from typing import Dict, List, Any, Optional

class BaseCRMAdapter(ABC):
    """Base class for all target CRM adapters"""
    
    @property
    @abstractmethod
    def name(self) -> str:
        """CRM identifier (e.g., 'dynamics365', 'hubspot')"""
        pass
    
    @property
    @abstractmethod
    def display_name(self) -> str:
        """Human-readable name"""
        pass
    
    @property
    @abstractmethod
    def supports_code_migration(self) -> bool:
        """Whether this CRM supports code/plugin migration"""
        pass
    
    @abstractmethod
    def get_object_mapping(self, sf_object: str) -> Dict[str, Any]:
        """Get target object mapping for a Salesforce object"""
        pass
    
    @abstractmethod
    def get_field_type_mapping(self, sf_type: str) -> Dict[str, Any]:
        """Get target field type for a Salesforce field type"""
        pass
    
    @abstractmethod
    def get_automation_approach(self, sf_component: Dict) -> str:
        """Get recommended approach for Salesforce automation"""
        pass
    
    @abstractmethod
    def get_system_prompt(self) -> str:
        """Get CRM-specific system prompt for LLM"""
        pass
    
    def convert_code(self, apex_code: str, component_type: str) -> Optional[str]:
        """Convert Apex code to target CRM code (if supported)"""
        if not self.supports_code_migration:
            return None
        return self._convert_code_impl(apex_code, component_type)
    
    def _convert_code_impl(self, apex_code: str, component_type: str) -> str:
        """Override in subclasses that support code migration"""
        raise NotImplementedError()
```

### 4.2 Dynamics 365 Adapter

```python
# apps/ai-service/app/adapters/dynamics365.py

from .base import BaseCRMAdapter
from typing import Dict, Any, Optional

class Dynamics365Adapter(BaseCRMAdapter):
    """Adapter for Microsoft Dynamics 365"""
    
    name = "dynamics365"
    display_name = "Microsoft Dynamics 365"
    supports_code_migration = True
    
    OBJECT_MAPPINGS = {
        'Account': {'target': 'account', 'label': 'Account'},
        'Contact': {'target': 'contact', 'label': 'Contact'},
        'Lead': {'target': 'lead', 'label': 'Lead'},
        'Opportunity': {'target': 'opportunity', 'label': 'Opportunity'},
        'Case': {'target': 'incident', 'label': 'Case'},
        'Task': {'target': 'task', 'label': 'Task'},
        'Event': {'target': 'appointment', 'label': 'Appointment'},
        'Campaign': {'target': 'campaign', 'label': 'Campaign'},
        'Product2': {'target': 'product', 'label': 'Product'},
    }
    
    FIELD_TYPE_MAPPINGS = {
        'string': {'target': 'SingleLine.Text', 'notes': 'Max 4000 chars'},
        'textarea': {'target': 'Multiple Lines of Text', 'notes': 'Memo field'},
        'picklist': {'target': 'Option Set', 'notes': 'Create Choice first'},
        'multipicklist': {'target': 'MultiSelect Option Set', 'notes': 'D365 v9+'},
        'boolean': {'target': 'Two Options', 'notes': 'Yes/No'},
        'currency': {'target': 'Currency', 'notes': 'With currency field'},
        'date': {'target': 'Date Only', 'notes': ''},
        'datetime': {'target': 'Date and Time', 'notes': ''},
        'reference': {'target': 'Lookup', 'notes': 'Create relationship'},
        'email': {'target': 'Email', 'notes': ''},
        'phone': {'target': 'Phone', 'notes': ''},
        'url': {'target': 'URL', 'notes': ''},
    }
    
    def get_object_mapping(self, sf_object: str) -> Dict[str, Any]:
        if sf_object in self.OBJECT_MAPPINGS:
            return self.OBJECT_MAPPINGS[sf_object]
        # Custom object
        clean_name = sf_object.replace('__c', '').replace('__mdt', '').lower()
        return {
            'target': f'new_{clean_name}',
            'label': sf_object.replace('__c', '').replace('_', ' '),
            'is_custom': True
        }
    
    def get_field_type_mapping(self, sf_type: str) -> Dict[str, Any]:
        return self.FIELD_TYPE_MAPPINGS.get(sf_type, {
            'target': sf_type,
            'notes': 'Manual mapping required'
        })
    
    def get_automation_approach(self, sf_component: Dict) -> str:
        comp_type = sf_component.get('type', '').lower()
        
        if 'trigger' in comp_type:
            return 'C# Plugin (IPlugin interface)'
        if 'flow' in comp_type:
            process_type = sf_component.get('processType', '')
            if process_type == 'Flow':
                return 'Power Apps + Power Automate'
            return 'Power Automate Cloud Flow'
        if 'class' in comp_type:
            name = sf_component.get('name', '').lower()
            if 'batch' in name:
                return 'Azure Function'
            if 'schedule' in name:
                return 'Scheduled Cloud Flow'
            if 'controller' in name:
                return 'Custom API'
            return 'C# Plugin'
        
        return 'Power Automate or Plugin'
    
    def get_system_prompt(self) -> str:
        return """## Microsoft Dynamics 365 Migration

### Object Mappings
Account → account, Contact → contact, Lead → lead, Opportunity → opportunity,
Case → incident, Task → task, Campaign → campaign, Custom__c → new_custom

### Code Conversion (Apex → C#)
- Trigger → Plugin (IPlugin interface)
- SOQL → QueryExpression or FetchXML  
- Trigger.new → context.InputParameters["Target"]
- insert/update/delete → service.Create/Update/Delete
- System.debug() → tracingService.Trace()

### Automation
- Flow → Power Automate Cloud Flow
- Scheduled Job → Scheduled Flow or Azure Function
- Validation Rule → Business Rule or Plugin
"""
    
    def _convert_code_impl(self, apex_code: str, component_type: str) -> str:
        # Returns C# plugin template/conversion
        # (Full implementation in agent.ts)
        return "// C# Plugin code conversion"
```

### 4.3 HubSpot Adapter

```python
# apps/ai-service/app/adapters/hubspot.py

from .base import BaseCRMAdapter
from typing import Dict, Any

class HubSpotAdapter(BaseCRMAdapter):
    """Adapter for HubSpot CRM"""
    
    name = "hubspot"
    display_name = "HubSpot CRM"
    supports_code_migration = False  # No server-side code
    
    OBJECT_MAPPINGS = {
        'Account': {'target': 'company', 'label': 'Company'},
        'Contact': {'target': 'contact', 'label': 'Contact'},
        'Lead': {'target': 'contact', 'label': 'Contact', 'notes': 'Use lifecycle stage'},
        'Opportunity': {'target': 'deal', 'label': 'Deal'},
        'Case': {'target': 'ticket', 'label': 'Ticket'},
        'Task': {'target': 'task', 'label': 'Task'},
        'Event': {'target': 'meeting', 'label': 'Meeting'},
        'Campaign': {'target': 'marketing_email', 'label': 'Marketing Email/Campaign'},
        'Product2': {'target': 'product', 'label': 'Product'},
    }
    
    FIELD_TYPE_MAPPINGS = {
        'string': {'target': 'text', 'notes': 'Single-line text'},
        'textarea': {'target': 'textarea', 'notes': 'Multi-line text'},
        'picklist': {'target': 'enumeration', 'notes': 'Dropdown select'},
        'multipicklist': {'target': 'enumeration', 'notes': 'Multiple checkboxes'},
        'boolean': {'target': 'booleancheckbox', 'notes': 'Checkbox'},
        'currency': {'target': 'number', 'notes': 'Number with currency format'},
        'date': {'target': 'date', 'notes': 'Date picker'},
        'datetime': {'target': 'datetime', 'notes': 'Date and time'},
        'reference': {'target': 'association', 'notes': 'Object association'},
        'email': {'target': 'text', 'notes': 'Text with email validation'},
        'phone': {'target': 'phonenumber', 'notes': 'Phone number'},
        'url': {'target': 'text', 'notes': 'Text with URL validation'},
    }
    
    def get_object_mapping(self, sf_object: str) -> Dict[str, Any]:
        if sf_object in self.OBJECT_MAPPINGS:
            return self.OBJECT_MAPPINGS[sf_object]
        # Custom object
        clean_name = sf_object.replace('__c', '').replace('__mdt', '').lower()
        return {
            'target': f'custom_{clean_name}',
            'label': sf_object.replace('__c', '').replace('_', ' '),
            'is_custom': True,
            'notes': 'Requires HubSpot Enterprise for custom objects'
        }
    
    def get_field_type_mapping(self, sf_type: str) -> Dict[str, Any]:
        return self.FIELD_TYPE_MAPPINGS.get(sf_type, {
            'target': 'text',
            'notes': 'Default to text, review manually'
        })
    
    def get_automation_approach(self, sf_component: Dict) -> str:
        comp_type = sf_component.get('type', '').lower()
        
        if 'trigger' in comp_type or 'class' in comp_type:
            return 'HubSpot Workflow + Webhooks (no server-side code)'
        if 'flow' in comp_type:
            return 'HubSpot Workflow'
        if 'validation' in comp_type:
            return 'HubSpot Property Validation or Workflow'
        
        return 'HubSpot Workflow'
    
    def get_system_prompt(self) -> str:
        return """## HubSpot CRM Migration

### Object Mappings
Account → Company, Contact → Contact, Lead → Contact (lifecycle stage),
Opportunity → Deal, Case → Ticket, Task → Task, Campaign → Marketing Email

### Key Differences from Salesforce
- No server-side code (Apex → Webhooks + external services)
- Leads and Contacts are merged (use lifecycle stages)
- Limited custom objects (Enterprise only)
- Workflows instead of Process Builder/Flows

### Automation
- Apex Trigger → HubSpot Workflow + Webhook to external API
- Flow → HubSpot Workflow
- Scheduled Job → Scheduled Workflow
- Validation Rule → Property validation or Workflow

### Important Notes
- HubSpot has no equivalent to Apex
- Complex logic requires external webhooks (Node.js, Python API)
- Custom objects require HubSpot Enterprise
"""
```

### 4.4 Zoho CRM Adapter

```python
# apps/ai-service/app/adapters/zoho.py

from .base import BaseCRMAdapter
from typing import Dict, Any

class ZohoAdapter(BaseCRMAdapter):
    """Adapter for Zoho CRM"""
    
    name = "zoho"
    display_name = "Zoho CRM"
    supports_code_migration = True  # Deluge scripting
    
    OBJECT_MAPPINGS = {
        'Account': {'target': 'Accounts', 'label': 'Account'},
        'Contact': {'target': 'Contacts', 'label': 'Contact'},
        'Lead': {'target': 'Leads', 'label': 'Lead'},
        'Opportunity': {'target': 'Deals', 'label': 'Deal'},
        'Case': {'target': 'Cases', 'label': 'Case'},
        'Task': {'target': 'Tasks', 'label': 'Task'},
        'Event': {'target': 'Events', 'label': 'Event'},
        'Campaign': {'target': 'Campaigns', 'label': 'Campaign'},
        'Product2': {'target': 'Products', 'label': 'Product'},
    }
    
    FIELD_TYPE_MAPPINGS = {
        'string': {'target': 'Single Line', 'notes': ''},
        'textarea': {'target': 'Multi Line', 'notes': ''},
        'picklist': {'target': 'Pick List', 'notes': ''},
        'multipicklist': {'target': 'Multi Select', 'notes': ''},
        'boolean': {'target': 'Checkbox', 'notes': ''},
        'currency': {'target': 'Currency', 'notes': ''},
        'date': {'target': 'Date', 'notes': ''},
        'datetime': {'target': 'Date/Time', 'notes': ''},
        'reference': {'target': 'Lookup', 'notes': ''},
        'email': {'target': 'Email', 'notes': ''},
        'phone': {'target': 'Phone', 'notes': ''},
        'url': {'target': 'URL', 'notes': ''},
    }
    
    def get_object_mapping(self, sf_object: str) -> Dict[str, Any]:
        if sf_object in self.OBJECT_MAPPINGS:
            return self.OBJECT_MAPPINGS[sf_object]
        clean_name = sf_object.replace('__c', '').replace('__mdt', '')
        return {
            'target': clean_name,
            'label': clean_name.replace('_', ' '),
            'is_custom': True
        }
    
    def get_field_type_mapping(self, sf_type: str) -> Dict[str, Any]:
        return self.FIELD_TYPE_MAPPINGS.get(sf_type, {
            'target': sf_type,
            'notes': 'Review mapping'
        })
    
    def get_automation_approach(self, sf_component: Dict) -> str:
        comp_type = sf_component.get('type', '').lower()
        
        if 'trigger' in comp_type:
            return 'Zoho Deluge Script (Custom Function)'
        if 'flow' in comp_type:
            return 'Zoho Blueprint or Workflow'
        if 'class' in comp_type:
            name = sf_component.get('name', '').lower()
            if 'batch' in name or 'schedule' in name:
                return 'Zoho Scheduled Function'
            return 'Zoho Deluge Custom Function'
        
        return 'Zoho Workflow or Deluge Script'
    
    def get_system_prompt(self) -> str:
        return """## Zoho CRM Migration

### Object Mappings
Account → Accounts, Contact → Contacts, Lead → Leads,
Opportunity → Deals, Case → Cases, Task → Tasks

### Code Conversion (Apex → Deluge)
- Apex Trigger → Deluge Custom Function
- SOQL → COQL (CRM Object Query Language)
- Classes → Deluge Scripts

### Deluge Example
```deluge
// Equivalent to Apex trigger
accountRecord = zoho.crm.getRecordById("Accounts", accountId);
if(accountRecord.get("Industry") == null)
{
    updateMap = Map();
    updateMap.put("Industry", "Other");
    zoho.crm.updateRecord("Accounts", accountId, updateMap);
}
```

### Automation
- Flow → Zoho Blueprint or Workflow
- Scheduled Job → Scheduled Deluge Function
- Validation Rule → Zoho Validation Rule
"""
    
    def _convert_code_impl(self, apex_code: str, component_type: str) -> str:
        # Return Deluge script template
        return """// Converted to Zoho Deluge Script
// Original: Apex {component_type}

// Get record
record = zoho.crm.getRecordById("Module", recordId);

// Your logic here

// Update record
updateMap = Map();
updateMap.put("Field", "Value");
zoho.crm.updateRecord("Module", recordId, updateMap);
"""
```

### 4.5 Adapter Registry

```python
# apps/ai-service/app/adapters/__init__.py

from .base import BaseCRMAdapter
from .dynamics365 import Dynamics365Adapter
from .hubspot import HubSpotAdapter
from .zoho import ZohoAdapter

# Registry of all adapters
ADAPTER_REGISTRY: dict[str, BaseCRMAdapter] = {
    'dynamics365': Dynamics365Adapter(),
    'hubspot': HubSpotAdapter(),
    'zoho': ZohoAdapter(),
}

def get_adapter(crm_name: str) -> BaseCRMAdapter:
    """Get adapter by CRM name"""
    adapter = ADAPTER_REGISTRY.get(crm_name)
    if not adapter:
        raise ValueError(f"Unknown CRM: {crm_name}")
    return adapter

def list_adapters() -> list[dict]:
    """List all available adapters"""
    return [
        {
            'name': adapter.name,
            'display_name': adapter.display_name,
            'supports_code': adapter.supports_code_migration,
        }
        for adapter in ADAPTER_REGISTRY.values()
    ]
```

---

## 5. Updated RAG Service

```python
# apps/ai-service/app/services/rag.py (Updated for multi-CRM)

from app.adapters import get_adapter, BaseCRMAdapter

class RAGService:
    def __init__(self, target_crm: str = 'dynamics365'):
        self.adapter: BaseCRMAdapter = get_adapter(target_crm)
    
    async def chat(
        self,
        org_id: str,
        message: str,
        target_crm: str = 'dynamics365',  # NEW: Target CRM parameter
        history: List[Dict] = None
    ) -> Dict[str, Any]:
        """Process chat with target-specific context"""
        
        # Get adapter for target CRM
        adapter = get_adapter(target_crm)
        
        # 1. Search user's Salesforce metadata
        metadata_results = VectorStoreManager.search(org_id, message, k=5)
        
        # 2. Search target CRM's documentation
        doc_results = await document_store.search(
            query=message,
            categories=[f"{adapter.display_name}*"],  # Filter by target CRM docs
            top_k=5
        )
        
        # 3. Build context with adapter-specific mappings
        context = self._build_context(metadata_results, doc_results, adapter)
        
        # 4. Generate response with target-specific system prompt
        system_prompt = self._build_system_prompt(adapter)
        response = await self._generate_response(message, context, system_prompt, history)
        
        return {
            "response": response,
            "target_crm": adapter.display_name,
            "sources": self._extract_sources(metadata_results, doc_results),
        }
    
    def _build_system_prompt(self, adapter: BaseCRMAdapter) -> str:
        """Build system prompt with target CRM specifics"""
        base_prompt = """You are an expert Salesforce migration assistant.
You help users migrate from Salesforce to {target_crm}.

{crm_specific_prompt}

## Response Guidelines
1. Use the target CRM's terminology
2. Provide specific object/field mappings
3. Explain automation alternatives
4. Include code examples if applicable
"""
        return base_prompt.format(
            target_crm=adapter.display_name,
            crm_specific_prompt=adapter.get_system_prompt()
        )
```

---

## 6. Frontend Changes

### 6.1 Target CRM Selection

```typescript
// apps/web/src/components/TargetCRMSelector.tsx

'use client';

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const TARGET_CRMS = [
  { id: 'dynamics365', name: 'Microsoft Dynamics 365', icon: '🔷' },
  { id: 'hubspot', name: 'HubSpot CRM', icon: '🟠' },
  { id: 'zoho', name: 'Zoho CRM', icon: '🔴' },
  { id: 'pipedrive', name: 'Pipedrive', icon: '🟢', disabled: true },
];

interface Props {
  value: string;
  onChange: (value: string) => void;
}

export function TargetCRMSelector({ value, onChange }: Props) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="w-64">
        <SelectValue placeholder="Select target CRM" />
      </SelectTrigger>
      <SelectContent>
        {TARGET_CRMS.map((crm) => (
          <SelectItem key={crm.id} value={crm.id} disabled={crm.disabled}>
            <span className="mr-2">{crm.icon}</span>
            {crm.name}
            {crm.disabled && <span className="ml-2 text-xs text-muted-foreground">(Coming soon)</span>}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
```

### 6.2 Updated Org Connection Flow

```typescript
// When connecting Salesforce org, user selects target CRM

export default function ConnectOrgPage() {
  const [targetCRM, setTargetCRM] = useState('dynamics365');
  
  // ... existing code ...
  
  return (
    <Card>
      <CardHeader>
        <CardTitle>Connect Salesforce Org</CardTitle>
        <CardDescription>
          Select your migration target and connect your Salesforce org
        </CardDescription>
      </CardHeader>
      <CardContent>
        {/* Target CRM Selection */}
        <div className="mb-6">
          <Label>Migration Target</Label>
          <TargetCRMSelector value={targetCRM} onChange={setTargetCRM} />
        </div>
        
        {/* Rest of connection form */}
        {/* ... */}
      </CardContent>
    </Card>
  );
}
```

---

## 7. CRM Comparison Table

| Feature | Dynamics 365 | HubSpot | Zoho CRM |
|---------|--------------|---------|----------|
| **Custom Objects** | ✅ Unlimited | ⚠️ Enterprise only | ✅ Yes |
| **Server-side Code** | ✅ C# Plugins | ❌ No | ✅ Deluge |
| **Workflows** | ✅ Power Automate | ✅ Workflows | ✅ Blueprint |
| **API** | ✅ Web API | ✅ REST API | ✅ REST API |
| **Apex → Code** | C# Plugin | Webhooks | Deluge Script |
| **SOQL → Query** | QueryExpression | API Filters | COQL |
| **Complexity** | High | Low | Medium |

---

## 8. Implementation Priority

| Priority | CRM | Effort | Notes |
|----------|-----|--------|-------|
| 1 | Dynamics 365 | ✅ Done | Current implementation |
| 2 | HubSpot | Medium | Popular, simpler (no code) |
| 3 | Zoho CRM | Medium | Has Deluge scripting |
| 4 | Pipedrive | Low | Basic fields only |
| 5 | Freshsales | Low | Similar to HubSpot |

---

## 9. Summary of Changes

| Component | Change Required |
|-----------|-----------------|
| **Database** | Add `target_crms`, mapping tables |
| **Python AI Service** | Add adapter pattern, registry |
| **RAG Service** | Target-specific system prompts |
| **Document Store** | Separate collections per CRM |
| **Frontend** | CRM selector, updated UI |
| **API** | Pass target CRM in requests |

---

## 10. Checklist

- [ ] Database schema for multi-CRM
- [ ] Base adapter interface
- [ ] Dynamics 365 adapter (exists)
- [ ] HubSpot adapter
- [ ] Zoho adapter
- [ ] Adapter registry
- [ ] Updated RAG service
- [ ] Frontend CRM selector
- [ ] Target-specific documentation upload
- [ ] Update API endpoints

---

## Document References

| Phase | Document |
|-------|----------|
| Previous | [Phase-6-Deployment.md](./Phase-6-Deployment.md) |
| Related | [Phase-4A-Migration-Knowledge-Base.md](./Phase-4A-Migration-Knowledge-Base.md) |
