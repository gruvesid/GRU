# Phase 4A: Salesforce to Dynamics 365 Migration Knowledge Base

## Document Information
| Property | Value |
|----------|-------|
| Document | Phase 4A - Migration Knowledge Base |
| Version | 1.0 |
| Purpose | Comprehensive SF to D365 mapping and conversion rules |
| Used By | AI Service (RAG System Prompt & Code Converter) |

---

## 1. Overview

This document contains all the knowledge required to:
1. Map Salesforce objects to Dynamics 365 entities
2. Convert Salesforce field types to D365 column types
3. Transform Apex code to C# Plugins
4. Convert Flows to Power Automate
5. Migrate Validation Rules to Business Rules

---

## 2. Object to Entity Mappings

### 2.1 Standard Object Mappings

| Salesforce Object | D365 Entity (Logical Name) | D365 Display Name | Notes |
|-------------------|---------------------------|-------------------|-------|
| Account | `account` | Account | Direct mapping |
| Contact | `contact` | Contact | Direct mapping |
| Lead | `lead` | Lead | Direct mapping |
| Opportunity | `opportunity` | Opportunity | Direct mapping |
| Case | `incident` | Case | Different logical name |
| Task | `task` | Task | Direct mapping |
| Event | `appointment` | Appointment | Different logical name |
| Campaign | `campaign` | Campaign | Direct mapping |
| CampaignMember | `campaignresponse` | Campaign Response | Different structure |
| Contract | `contract` | Contract | Direct mapping |
| Order | `salesorder` | Order | Different logical name |
| OrderItem | `salesorderdetail` | Order Product | Different logical name |
| Product2 | `product` | Product | Different name |
| PricebookEntry | `productpricelevel` | Price List Item | Different structure |
| Quote | `quote` | Quote | Direct mapping |
| QuoteLineItem | `quotedetail` | Quote Product | Different logical name |
| User | `systemuser` | User | Different logical name |
| Group | `team` | Team | Different name |
| Note | `annotation` | Note | Different logical name |
| Attachment | `annotation` | Note (with file) | Merged in D365 |
| ContentDocument | `annotation` | Note | Different structure |
| EmailMessage | `email` | Email | Direct mapping |
| Activity | `activitypointer` | Activity | Base entity |

### 2.2 Custom Object Mapping Rules

| Salesforce Pattern | D365 Pattern | Example |
|-------------------|--------------|---------|
| `CustomObject__c` | `new_customobject` | `Invoice__c` → `new_invoice` |
| `CustomObject__mdt` | Custom table + Solution | Metadata → Configuration |
| `CustomObject__e` | Real-time workflow or Plugin | Platform Event → Webhook |
| `CustomObject__x` | Virtual Entity | External Object → Virtual Entity |
| `CustomObject__Share` | Team/Sharing rules | Sharing → Access Team |
| `CustomObject__History` | Audit History | Field History → Audit |

### 2.3 D365 Entity Creation Pattern

```csharp
// Creating a custom entity in D365 (programmatically)
public class EntityCreator
{
    public void CreateCustomEntity(IOrganizationService service)
    {
        CreateEntityRequest request = new CreateEntityRequest
        {
            Entity = new EntityMetadata
            {
                SchemaName = "new_invoice",
                DisplayName = new Label("Invoice", 1033),
                DisplayCollectionName = new Label("Invoices", 1033),
                OwnershipType = OwnershipTypes.UserOwned,
                IsActivity = false,
            },
            PrimaryAttribute = new StringAttributeMetadata
            {
                SchemaName = "new_name",
                RequiredLevel = new AttributeRequiredLevelManagedProperty(
                    AttributeRequiredLevel.ApplicationRequired),
                MaxLength = 100,
                DisplayName = new Label("Invoice Name", 1033),
            }
        };
        
        service.Execute(request);
    }
}
```

---

## 3. Field Type Mappings

### 3.1 Complete Field Type Conversion Table

| Salesforce Type | D365 Type | D365 Attribute Class | Notes |
|-----------------|-----------|---------------------|-------|
| `Text` | `SingleLine.Text` | `StringAttributeMetadata` | Max 4000 chars |
| `Text Area` | `SingleLine.TextArea` | `StringAttributeMetadata` | Format = TextArea |
| `Text Area (Long)` | `Multiple Lines of Text` | `MemoAttributeMetadata` | Max 1MB |
| `Text Area (Rich)` | `Multiple Lines of Text` | `MemoAttributeMetadata` | Format = RichText |
| `Number` | `Whole Number` | `IntegerAttributeMetadata` | -2B to 2B |
| `Currency` | `Currency` | `MoneyAttributeMetadata` | With currency field |
| `Percent` | `Decimal Number` | `DecimalAttributeMetadata` | Precision 2 |
| `Phone` | `SingleLine.Phone` | `StringAttributeMetadata` | Format = Phone |
| `Email` | `SingleLine.Email` | `StringAttributeMetadata` | Format = Email |
| `URL` | `SingleLine.URL` | `StringAttributeMetadata` | Format = Url |
| `Checkbox` | `Two Options` | `BooleanAttributeMetadata` | Yes/No |
| `Date` | `Date Only` | `DateTimeAttributeMetadata` | DateOnly format |
| `Date/Time` | `Date and Time` | `DateTimeAttributeMetadata` | UserLocal |
| `Picklist` | `Option Set` | `PicklistAttributeMetadata` | Local or Global |
| `Multi-Select Picklist` | `MultiSelect Option Set` | `MultiSelectPicklistAttributeMetadata` | D365 v9+ |
| `Lookup` | `Lookup` | `LookupAttributeMetadata` | Single target |
| `Master-Detail` | `Lookup` (Parental) | `LookupAttributeMetadata` | Cascade delete |
| `Formula` | `Calculated Field` | Various | Or Rollup field |
| `Roll-Up Summary` | `Rollup Field` | Various | Async calculation |
| `Auto Number` | `Auto Number` | `StringAttributeMetadata` | Format = AutoNumber |
| `External Lookup` | `Virtual Entity Lookup` | `LookupAttributeMetadata` | External data |
| `Geolocation` | `Two Decimal Fields` | Custom | Lat/Long separate |
| `Encrypted Text` | `SingleLine.Text` | `StringAttributeMetadata` | Use Azure Key Vault |

### 3.2 Field Creation Code Example

```csharp
// Creating different field types in D365
public class FieldCreator
{
    private IOrganizationService _service;
    
    // Text Field
    public void CreateTextField(string entityName, string fieldName)
    {
        CreateAttributeRequest request = new CreateAttributeRequest
        {
            EntityName = entityName,
            Attribute = new StringAttributeMetadata
            {
                SchemaName = fieldName,
                DisplayName = new Label(fieldName.Replace("new_", ""), 1033),
                RequiredLevel = new AttributeRequiredLevelManagedProperty(
                    AttributeRequiredLevel.None),
                MaxLength = 100
            }
        };
        _service.Execute(request);
    }
    
    // Lookup Field
    public void CreateLookupField(string entityName, string fieldName, string targetEntity)
    {
        CreateOneToManyRequest request = new CreateOneToManyRequest
        {
            Lookup = new LookupAttributeMetadata
            {
                SchemaName = fieldName,
                DisplayName = new Label(fieldName.Replace("new_", ""), 1033),
            },
            OneToManyRelationship = new OneToManyRelationshipMetadata
            {
                ReferencedEntity = targetEntity,
                ReferencingEntity = entityName,
                SchemaName = $"new_{targetEntity}_{entityName}",
            }
        };
        _service.Execute(request);
    }
    
    // Option Set (Picklist)
    public void CreateOptionSet(string entityName, string fieldName, Dictionary<int, string> options)
    {
        OptionSetMetadata optionSet = new OptionSetMetadata
        {
            IsGlobal = false,
            OptionSetType = OptionSetType.Picklist,
        };
        
        foreach (var opt in options)
        {
            optionSet.Options.Add(new OptionMetadata(
                new Label(opt.Value, 1033), opt.Key));
        }
        
        CreateAttributeRequest request = new CreateAttributeRequest
        {
            EntityName = entityName,
            Attribute = new PicklistAttributeMetadata
            {
                SchemaName = fieldName,
                DisplayName = new Label(fieldName.Replace("new_", ""), 1033),
                OptionSet = optionSet
            }
        };
        _service.Execute(request);
    }
}
```

---

## 4. Apex to C# Plugin Conversion

### 4.1 Trigger to Plugin Mapping

| Apex Trigger Event | D365 Plugin Stage | Message | Notes |
|-------------------|-------------------|---------|-------|
| `before insert` | Pre-Operation (20) | Create | Sync |
| `after insert` | Post-Operation (40) | Create | Sync/Async |
| `before update` | Pre-Operation (20) | Update | Sync |
| `after update` | Post-Operation (40) | Update | Sync/Async |
| `before delete` | Pre-Operation (20) | Delete | Sync |
| `after delete` | Post-Operation (40) | Delete | Sync/Async |
| `after undelete` | Post-Operation (40) | Create | With specific logic |

### 4.2 Complete Trigger Conversion Example

**Salesforce Apex Trigger:**
```apex
trigger AccountTrigger on Account (before insert, before update, after insert, after update) {
    if (Trigger.isBefore) {
        if (Trigger.isInsert) {
            AccountTriggerHandler.beforeInsert(Trigger.new);
        }
        if (Trigger.isUpdate) {
            AccountTriggerHandler.beforeUpdate(Trigger.new, Trigger.oldMap);
        }
    }
    if (Trigger.isAfter) {
        if (Trigger.isInsert) {
            AccountTriggerHandler.afterInsert(Trigger.new);
        }
        if (Trigger.isUpdate) {
            AccountTriggerHandler.afterUpdate(Trigger.new, Trigger.oldMap);
        }
    }
}

public class AccountTriggerHandler {
    public static void beforeInsert(List<Account> newAccounts) {
        for (Account acc : newAccounts) {
            if (String.isBlank(acc.Industry)) {
                acc.Industry = 'Other';
            }
            acc.Description = 'Created: ' + System.now();
        }
    }
    
    public static void beforeUpdate(List<Account> newAccounts, Map<Id, Account> oldMap) {
        for (Account acc : newAccounts) {
            Account oldAcc = oldMap.get(acc.Id);
            if (acc.AnnualRevenue != oldAcc.AnnualRevenue) {
                acc.Description = 'Revenue changed from ' + oldAcc.AnnualRevenue + ' to ' + acc.AnnualRevenue;
            }
        }
    }
    
    public static void afterInsert(List<Account> newAccounts) {
        List<Task> tasksToCreate = new List<Task>();
        for (Account acc : newAccounts) {
            Task t = new Task();
            t.Subject = 'Welcome call for ' + acc.Name;
            t.WhatId = acc.Id;
            t.ActivityDate = Date.today().addDays(7);
            tasksToCreate.add(t);
        }
        insert tasksToCreate;
    }
    
    public static void afterUpdate(List<Account> newAccounts, Map<Id, Account> oldMap) {
        List<Contact> contactsToUpdate = new List<Contact>();
        Set<Id> accountIds = new Set<Id>();
        
        for (Account acc : newAccounts) {
            Account oldAcc = oldMap.get(acc.Id);
            if (acc.BillingCity != oldAcc.BillingCity) {
                accountIds.add(acc.Id);
            }
        }
        
        if (!accountIds.isEmpty()) {
            for (Contact c : [SELECT Id, MailingCity, AccountId FROM Contact WHERE AccountId IN :accountIds]) {
                Account acc = (Account) Trigger.newMap.get(c.AccountId);
                c.MailingCity = acc.BillingCity;
                contactsToUpdate.add(c);
            }
            update contactsToUpdate;
        }
    }
}
```

**Converted D365 C# Plugin:**
```csharp
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;
using System;
using System.Collections.Generic;
using System.Linq;

namespace Plugins
{
    /// <summary>
    /// Converted from Salesforce AccountTrigger
    /// Register for: account entity
    /// Messages: Create, Update
    /// Stages: Pre-Operation (20), Post-Operation (40)
    /// </summary>
    public class AccountPlugin : IPlugin
    {
        public void Execute(IServiceProvider serviceProvider)
        {
            // Get services
            var context = (IPluginExecutionContext)serviceProvider.GetService(typeof(IPluginExecutionContext));
            var factory = (IOrganizationServiceFactory)serviceProvider.GetService(typeof(IOrganizationServiceFactory));
            var service = factory.CreateOrganizationService(context.UserId);
            var trace = (ITracingService)serviceProvider.GetService(typeof(ITracingService));

            try
            {
                trace.Trace($"AccountPlugin: {context.MessageName}, Stage: {context.Stage}");

                // Get target entity
                Entity target = context.InputParameters.Contains("Target") 
                    ? (Entity)context.InputParameters["Target"] 
                    : null;
                    
                // Get pre-image for updates
                Entity preImage = context.PreEntityImages.Contains("PreImage")
                    ? context.PreEntityImages["PreImage"]
                    : null;

                // Route to appropriate handler
                switch (context.MessageName.ToLower())
                {
                    case "create":
                        if (context.Stage == 20) // Pre-Operation
                            BeforeInsert(target, trace);
                        else if (context.Stage == 40) // Post-Operation
                            AfterInsert(target, service, trace);
                        break;
                        
                    case "update":
                        if (context.Stage == 20) // Pre-Operation
                            BeforeUpdate(target, preImage, trace);
                        else if (context.Stage == 40) // Post-Operation
                            AfterUpdate(target, preImage, service, trace);
                        break;
                }
            }
            catch (Exception ex)
            {
                trace.Trace($"Error: {ex.Message}");
                throw new InvalidPluginExecutionException(ex.Message, ex);
            }
        }

        /// <summary>
        /// Equivalent to Apex: beforeInsert
        /// </summary>
        private void BeforeInsert(Entity account, ITracingService trace)
        {
            trace.Trace("BeforeInsert");
            
            // Set default Industry if blank
            // Apex: if (String.isBlank(acc.Industry)) acc.Industry = 'Other';
            if (!account.Contains("industrycode") || account["industrycode"] == null)
            {
                account["industrycode"] = new OptionSetValue(9); // Other
            }
            
            // Set description
            // Apex: acc.Description = 'Created: ' + System.now();
            account["description"] = $"Created: {DateTime.UtcNow}";
        }

        /// <summary>
        /// Equivalent to Apex: beforeUpdate
        /// </summary>
        private void BeforeUpdate(Entity account, Entity preImage, ITracingService trace)
        {
            trace.Trace("BeforeUpdate");
            
            // Check if revenue changed
            // Apex: if (acc.AnnualRevenue != oldAcc.AnnualRevenue)
            Money newRevenue = account.GetAttributeValue<Money>("revenue");
            Money oldRevenue = preImage?.GetAttributeValue<Money>("revenue");
            
            if (newRevenue?.Value != oldRevenue?.Value)
            {
                account["description"] = $"Revenue changed from {oldRevenue?.Value ?? 0} to {newRevenue?.Value ?? 0}";
            }
        }

        /// <summary>
        /// Equivalent to Apex: afterInsert
        /// </summary>
        private void AfterInsert(Entity account, IOrganizationService service, ITracingService trace)
        {
            trace.Trace("AfterInsert");
            
            // Create welcome task
            // Apex: Task t = new Task(); t.Subject = 'Welcome call for ' + acc.Name;
            Entity task = new Entity("task");
            task["subject"] = $"Welcome call for {account.GetAttributeValue<string>("name")}";
            task["regardingobjectid"] = new EntityReference("account", account.Id);
            task["scheduledend"] = DateTime.Today.AddDays(7);
            
            service.Create(task);
            trace.Trace($"Created task for account {account.Id}");
        }

        /// <summary>
        /// Equivalent to Apex: afterUpdate
        /// </summary>
        private void AfterUpdate(Entity account, Entity preImage, IOrganizationService service, ITracingService trace)
        {
            trace.Trace("AfterUpdate");
            
            // Check if billing city changed
            // Apex: if (acc.BillingCity != oldAcc.BillingCity)
            string newCity = account.GetAttributeValue<string>("address1_city");
            string oldCity = preImage?.GetAttributeValue<string>("address1_city");
            
            if (newCity != oldCity)
            {
                trace.Trace($"City changed from {oldCity} to {newCity}");
                
                // Query related contacts
                // Apex: SELECT Id, MailingCity, AccountId FROM Contact WHERE AccountId IN :accountIds
                QueryExpression query = new QueryExpression("contact")
                {
                    ColumnSet = new ColumnSet("contactid", "address1_city"),
                    Criteria = new FilterExpression
                    {
                        Conditions =
                        {
                            new ConditionExpression("parentcustomerid", ConditionOperator.Equal, account.Id)
                        }
                    }
                };
                
                EntityCollection contacts = service.RetrieveMultiple(query);
                
                foreach (Entity contact in contacts.Entities)
                {
                    // Update contact city
                    // Apex: c.MailingCity = acc.BillingCity;
                    Entity updateContact = new Entity("contact", contact.Id);
                    updateContact["address1_city"] = newCity;
                    service.Update(updateContact);
                }
                
                trace.Trace($"Updated {contacts.Entities.Count} contacts");
            }
        }
    }
}
```

### 4.3 Plugin Registration Steps

```xml
<!-- Plugin Registration Tool Steps -->
1. Register Assembly:
   - Name: YourSolution.Plugins
   - Isolation Mode: Sandbox
   - Location: Database

2. Register Steps:
   Step 1: Account Pre-Create
   - Message: Create
   - Primary Entity: account
   - Stage: Pre-Operation
   - Execution Mode: Synchronous
   
   Step 2: Account Post-Create
   - Message: Create
   - Primary Entity: account
   - Stage: Post-Operation
   - Execution Mode: Asynchronous
   
   Step 3: Account Pre-Update
   - Message: Update
   - Primary Entity: account
   - Stage: Pre-Operation
   - Execution Mode: Synchronous
   - Pre-Image: Include all fields needed
   
   Step 4: Account Post-Update
   - Message: Update
   - Primary Entity: account
   - Stage: Post-Operation
   - Execution Mode: Asynchronous
   - Pre-Image: Include all fields needed
```

---

## 5. SOQL to D365 Query Conversion

### 5.1 Query Conversion Examples

| Salesforce SOQL | D365 QueryExpression |
|-----------------|---------------------|
| `SELECT Id, Name FROM Account` | `new QueryExpression("account") { ColumnSet = new ColumnSet("accountid", "name") }` |
| `WHERE Name = 'Test'` | `Criteria.AddCondition("name", ConditionOperator.Equal, "Test")` |
| `WHERE Name LIKE '%Test%'` | `Criteria.AddCondition("name", ConditionOperator.Contains, "Test")` |
| `WHERE CreatedDate > 2024-01-01` | `Criteria.AddCondition("createdon", ConditionOperator.GreaterThan, date)` |
| `WHERE Id IN :ids` | `Criteria.AddCondition("accountid", ConditionOperator.In, ids.ToArray())` |
| `ORDER BY Name ASC` | `AddOrder("name", OrderType.Ascending)` |
| `LIMIT 100` | `TopCount = 100` |

### 5.2 Complex Query Conversion

**Salesforce SOQL:**
```apex
List<Contact> contacts = [
    SELECT Id, FirstName, LastName, Email, Account.Name
    FROM Contact
    WHERE Account.Industry = 'Technology'
    AND CreatedDate >= :startDate
    AND (Email LIKE '%@gmail.com' OR Email LIKE '%@yahoo.com')
    ORDER BY LastName ASC
    LIMIT 50
];
```

**D365 QueryExpression:**
```csharp
QueryExpression query = new QueryExpression("contact")
{
    ColumnSet = new ColumnSet("contactid", "firstname", "lastname", "emailaddress1"),
    TopCount = 50,
    Orders = 
    {
        new OrderExpression("lastname", OrderType.Ascending)
    }
};

// Link to Account (equivalent to Account.Name)
LinkEntity accountLink = query.AddLink("account", "parentcustomerid", "accountid");
accountLink.Columns.AddColumn("name");
accountLink.EntityAlias = "account";

// Filter by Account.Industry = 'Technology'
accountLink.LinkCriteria.AddCondition("industrycode", ConditionOperator.Equal, 10); // Technology

// CreatedDate >= startDate
query.Criteria.AddCondition("createdon", ConditionOperator.GreaterEqual, startDate);

// Email LIKE '%@gmail.com' OR Email LIKE '%@yahoo.com'
FilterExpression emailFilter = new FilterExpression(LogicalOperator.Or);
emailFilter.AddCondition("emailaddress1", ConditionOperator.EndsWith, "@gmail.com");
emailFilter.AddCondition("emailaddress1", ConditionOperator.EndsWith, "@yahoo.com");
query.Criteria.AddFilter(emailFilter);

EntityCollection results = service.RetrieveMultiple(query);
```

**D365 FetchXML (Alternative):**
```xml
<fetch top="50">
  <entity name="contact">
    <attribute name="contactid"/>
    <attribute name="firstname"/>
    <attribute name="lastname"/>
    <attribute name="emailaddress1"/>
    <order attribute="lastname" descending="false"/>
    <filter>
      <condition attribute="createdon" operator="ge" value="2024-01-01"/>
      <filter type="or">
        <condition attribute="emailaddress1" operator="ends-with" value="@gmail.com"/>
        <condition attribute="emailaddress1" operator="ends-with" value="@yahoo.com"/>
      </filter>
    </filter>
    <link-entity name="account" from="accountid" to="parentcustomerid" alias="account">
      <attribute name="name"/>
      <filter>
        <condition attribute="industrycode" operator="eq" value="10"/>
      </filter>
    </link-entity>
  </entity>
</fetch>
```

---

## 6. Apex Class Conversion Patterns

### 6.1 Controller Class → Custom API

**Salesforce Apex Controller:**
```apex
@RestResource(urlMapping='/api/account/*')
global class AccountController {
    
    @HttpGet
    global static Account getAccount() {
        RestRequest req = RestContext.request;
        String accountId = req.requestURI.substringAfterLast('/');
        return [SELECT Id, Name, Industry FROM Account WHERE Id = :accountId];
    }
    
    @HttpPost
    global static String createAccount(String name, String industry) {
        Account acc = new Account(Name = name, Industry = industry);
        insert acc;
        return acc.Id;
    }
}
```

**D365 Custom API:**
```csharp
using Microsoft.Xrm.Sdk;
using System;

namespace Plugins
{
    /// <summary>
    /// Custom API: new_GetAccount
    /// Request Parameters: AccountId (String)
    /// Response Properties: AccountData (String - JSON)
    /// </summary>
    public class GetAccountApi : IPlugin
    {
        public void Execute(IServiceProvider serviceProvider)
        {
            var context = (IPluginExecutionContext)serviceProvider.GetService(typeof(IPluginExecutionContext));
            var factory = (IOrganizationServiceFactory)serviceProvider.GetService(typeof(IOrganizationServiceFactory));
            var service = factory.CreateOrganizationService(context.UserId);

            // Get input parameter
            string accountId = (string)context.InputParameters["AccountId"];
            
            // Retrieve account
            Entity account = service.Retrieve("account", new Guid(accountId), 
                new ColumnSet("name", "industrycode"));
            
            // Set output
            context.OutputParameters["AccountData"] = SerializeAccount(account);
        }
        
        private string SerializeAccount(Entity account)
        {
            return System.Text.Json.JsonSerializer.Serialize(new
            {
                Id = account.Id,
                Name = account.GetAttributeValue<string>("name"),
                Industry = account.GetAttributeValue<OptionSetValue>("industrycode")?.Value
            });
        }
    }
    
    /// <summary>
    /// Custom API: new_CreateAccount
    /// Request Parameters: Name (String), Industry (Integer)
    /// Response Properties: AccountId (String)
    /// </summary>
    public class CreateAccountApi : IPlugin
    {
        public void Execute(IServiceProvider serviceProvider)
        {
            var context = (IPluginExecutionContext)serviceProvider.GetService(typeof(IPluginExecutionContext));
            var factory = (IOrganizationServiceFactory)serviceProvider.GetService(typeof(IOrganizationServiceFactory));
            var service = factory.CreateOrganizationService(context.UserId);

            // Get input parameters
            string name = (string)context.InputParameters["Name"];
            int industry = (int)context.InputParameters["Industry"];
            
            // Create account
            Entity account = new Entity("account");
            account["name"] = name;
            account["industrycode"] = new OptionSetValue(industry);
            
            Guid accountId = service.Create(account);
            
            // Set output
            context.OutputParameters["AccountId"] = accountId.ToString();
        }
    }
}
```

### 6.2 Batch Apex → Azure Function

**Salesforce Batch Apex:**
```apex
global class AccountCleanupBatch implements Database.Batchable<sObject>, Database.Stateful {
    global Integer recordsProcessed = 0;
    
    global Database.QueryLocator start(Database.BatchableContext BC) {
        return Database.getQueryLocator([
            SELECT Id, Name, LastActivityDate 
            FROM Account 
            WHERE LastActivityDate < LAST_N_YEARS:2
        ]);
    }
    
    global void execute(Database.BatchableContext BC, List<Account> scope) {
        for (Account acc : scope) {
            acc.Description = 'Inactive - No activity in 2 years';
            recordsProcessed++;
        }
        update scope;
    }
    
    global void finish(Database.BatchableContext BC) {
        System.debug('Processed ' + recordsProcessed + ' records');
    }
}
```

**D365 Azure Function:**
```csharp
using Microsoft.Azure.WebJobs;
using Microsoft.Extensions.Logging;
using Microsoft.PowerPlatform.Dataverse.Client;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;
using System;

public static class AccountCleanupFunction
{
    [FunctionName("AccountCleanupBatch")]
    public static void Run(
        [TimerTrigger("0 0 2 * * *")] TimerInfo timer,  // Run at 2 AM daily
        ILogger log)
    {
        log.LogInformation("AccountCleanupBatch started");
        
        // Connect to Dataverse
        var connectionString = Environment.GetEnvironmentVariable("DataverseConnection");
        using var service = new ServiceClient(connectionString);
        
        int recordsProcessed = 0;
        int pageSize = 500;
        int pageNumber = 1;
        
        // Query accounts with no activity in 2 years
        QueryExpression query = new QueryExpression("account")
        {
            ColumnSet = new ColumnSet("accountid", "name"),
            PageInfo = new PagingInfo { Count = pageSize, PageNumber = pageNumber },
            Criteria = new FilterExpression
            {
                Conditions =
                {
                    new ConditionExpression(
                        "lastusedincampaign", 
                        ConditionOperator.OlderThanXYears, 
                        2)
                }
            }
        };
        
        EntityCollection results;
        do
        {
            results = service.RetrieveMultiple(query);
            
            foreach (Entity account in results.Entities)
            {
                Entity updateAccount = new Entity("account", account.Id);
                updateAccount["description"] = "Inactive - No activity in 2 years";
                service.Update(updateAccount);
                recordsProcessed++;
            }
            
            query.PageInfo.PageNumber++;
            query.PageInfo.PagingCookie = results.PagingCookie;
            
        } while (results.MoreRecords);
        
        log.LogInformation($"Processed {recordsProcessed} records");
    }
}
```

### 6.3 Scheduled Apex → Power Automate Scheduled Flow

**Salesforce Scheduled Apex:**
```apex
global class DailyLeadFollowUp implements Schedulable {
    global void execute(SchedulableContext SC) {
        List<Lead> leadsToUpdate = [
            SELECT Id, Status, LastModifiedDate
            FROM Lead
            WHERE Status = 'Open'
            AND LastModifiedDate < :Date.today().addDays(-7)
        ];
        
        for (Lead l : leadsToUpdate) {
            l.Status = 'Working';
            l.Description = 'Auto-updated - needs follow up';
        }
        update leadsToUpdate;
    }
}
```

**D365 Power Automate Flow (JSON Definition):**
```json
{
  "definition": {
    "$schema": "https://schema.management.azure.com/...",
    "triggers": {
      "Recurrence": {
        "type": "Recurrence",
        "recurrence": {
          "frequency": "Day",
          "interval": 1,
          "startTime": "2024-01-01T08:00:00Z"
        }
      }
    },
    "actions": {
      "List_Leads": {
        "type": "OpenApiConnection",
        "inputs": {
          "host": { "connectionName": "shared_commondataserviceforapps" },
          "method": "get",
          "path": "/v2/datasets/@{encodeURIComponent('org.crm.dynamics.com')}/tables/@{encodeURIComponent('leads')}/items",
          "queries": {
            "$filter": "statuscode eq 1 and modifiedon lt @{addDays(utcNow(), -7)}"
          }
        }
      },
      "Apply_to_each": {
        "type": "Foreach",
        "foreach": "@outputs('List_Leads')?['body/value']",
        "actions": {
          "Update_Lead": {
            "type": "OpenApiConnection",
            "inputs": {
              "host": { "connectionName": "shared_commondataserviceforapps" },
              "method": "patch",
              "path": "/v2/datasets/@{encodeURIComponent('org.crm.dynamics.com')}/tables/@{encodeURIComponent('leads')}/items/@{items('Apply_to_each')?['leadid']}",
              "body": {
                "statuscode": 2,
                "description": "Auto-updated - needs follow up"
              }
            }
          }
        }
      }
    }
  }
}
```

---

## 7. Flow to Power Automate Conversion

### 7.1 Flow Type Mappings

| Salesforce Flow Type | Power Automate Equivalent | Notes |
|---------------------|---------------------------|-------|
| Screen Flow | Model-driven app custom page | Or Canvas App |
| Record-Triggered Flow | Automated Cloud Flow | Dataverse trigger |
| Schedule-Triggered Flow | Scheduled Cloud Flow | Recurrence trigger |
| Platform Event-Triggered | Automated Flow with Webhook | Or Service Bus |
| Autolaunched Flow | Instant Cloud Flow | Manual or child flow |

### 7.2 Flow Element Mappings

| Salesforce Element | Power Automate Action |
|-------------------|----------------------|
| Get Records | List rows (Dataverse) |
| Create Records | Add a new row |
| Update Records | Update a row |
| Delete Records | Delete a row |
| Loop | Apply to each |
| Decision | Condition |
| Assignment | Set variable / Compose |
| Screen | Respond to PowerApps |

---

## 8. Validation Rule to Business Rule

### 8.1 Validation Rule Conversion

**Salesforce Validation Rule:**
```
Rule Name: Require_Phone_for_Enterprise
Object: Account
Error Condition: AND(
    ISPICKVAL(Type, 'Enterprise'),
    ISBLANK(Phone)
)
Error Message: Phone is required for Enterprise accounts
```

**D365 Business Rule:**
```
Entity: Account
Scope: Entity
Condition: Account Type equals Enterprise
Action: Set Field Required - Phone = Business Required
         Show Error Message - "Phone is required for Enterprise accounts"
```

### 8.2 Complex Validation → Plugin

For complex validations that can't be handled by Business Rules, use a Pre-Validation plugin:

```csharp
/// <summary>
/// Complex validation plugin
/// Stage: Pre-Validation (10)
/// </summary>
public class AccountValidationPlugin : IPlugin
{
    public void Execute(IServiceProvider serviceProvider)
    {
        var context = (IPluginExecutionContext)serviceProvider.GetService(typeof(IPluginExecutionContext));
        Entity target = (Entity)context.InputParameters["Target"];
        
        // Validation: Phone required for Enterprise accounts
        OptionSetValue accountType = target.GetAttributeValue<OptionSetValue>("customertypecode");
        string phone = target.GetAttributeValue<string>("telephone1");
        
        if (accountType?.Value == 3 && string.IsNullOrEmpty(phone)) // 3 = Enterprise
        {
            throw new InvalidPluginExecutionException("Phone is required for Enterprise accounts");
        }
        
        // Cross-object validation
        var factory = (IOrganizationServiceFactory)serviceProvider.GetService(typeof(IOrganizationServiceFactory));
        var service = factory.CreateOrganizationService(context.UserId);
        
        // Check duplicate name
        QueryExpression query = new QueryExpression("account")
        {
            Criteria = new FilterExpression
            {
                Conditions =
                {
                    new ConditionExpression("name", ConditionOperator.Equal, 
                        target.GetAttributeValue<string>("name"))
                }
            }
        };
        
        if (context.MessageName == "Update")
        {
            query.Criteria.AddCondition("accountid", ConditionOperator.NotEqual, target.Id);
        }
        
        if (service.RetrieveMultiple(query).Entities.Count > 0)
        {
            throw new InvalidPluginExecutionException("An account with this name already exists");
        }
    }
}
```

---

## 9. AI Service Integration Code

Add this to the AI Service's RAG system prompt and code converter:

### 9.1 System Prompt Addition (for `app/services/rag.py`)

```python
MIGRATION_KNOWLEDGE = """
## Salesforce to Dynamics 365 Migration Knowledge

### Object Mappings
- Account → account
- Contact → contact  
- Lead → lead
- Opportunity → opportunity
- Case → incident
- Task → task
- Event → appointment
- Campaign → campaign
- Custom Object (XXX__c) → new_xxx

### Field Type Mappings
- Text → SingleLine.Text
- Text Area → Multiple Lines of Text
- Number → Whole Number
- Currency → Currency
- Percent → Decimal Number
- Checkbox → Two Options
- Date → Date Only
- DateTime → Date and Time
- Picklist → Option Set
- Multi-Select Picklist → MultiSelect Option Set
- Lookup → Lookup
- Master-Detail → Lookup (Parental)
- Formula → Calculated Field
- Roll-Up Summary → Rollup Field

### Code Conversion Rules
1. Apex Trigger → C# Plugin (IPlugin interface)
   - before insert → Pre-Operation (Stage 20) + Create message
   - after insert → Post-Operation (Stage 40) + Create message
   - before update → Pre-Operation (Stage 20) + Update message
   - after update → Post-Operation (Stage 40) + Update message
   - before delete → Pre-Operation (Stage 20) + Delete message
   - after delete → Post-Operation (Stage 40) + Delete message

2. SOQL → QueryExpression or FetchXML
   - SELECT → ColumnSet
   - FROM → EntityName
   - WHERE → Criteria with ConditionExpression
   - ORDER BY → Orders
   - LIMIT → TopCount

3. Apex Variables → C# Variables
   - Trigger.new → context.InputParameters["Target"]
   - Trigger.old → context.PreEntityImages["PreImage"]
   - Trigger.newMap → Dictionary from Target
   - Trigger.oldMap → Dictionary from PreImage

4. DML Operations → Service Methods
   - insert → service.Create()
   - update → service.Update()
   - delete → service.Delete()
   - upsert → service.Upsert() (or Create/Update logic)

5. Flow → Power Automate
   - Screen Flow → Canvas App or Custom Page
   - Record-Triggered → Dataverse trigger flow
   - Scheduled Flow → Scheduled cloud flow

6. Validation Rule → Business Rule or Pre-Validation Plugin
"""
```

### 9.2 Code Converter Enhancement (for `app/services/code_converter.py`)

```python
APEX_TO_CSHARP_RULES = """
## Apex to C# Conversion Rules

### Class Structure
Apex:
```
public class MyClass {
    public void myMethod() { }
}
```
C#:
```
public class MyClass : IPlugin {
    public void Execute(IServiceProvider serviceProvider) { }
}
```

### Data Types
| Apex | C# |
|------|-----|
| String | string |
| Integer | int |
| Decimal | decimal |
| Boolean | bool |
| Date | DateTime |
| DateTime | DateTime |
| Id | Guid |
| List<T> | List<T> |
| Set<T> | HashSet<T> |
| Map<K,V> | Dictionary<K,V> |
| sObject | Entity |

### Null Handling
Apex: String.isBlank(str)
C#: string.IsNullOrEmpty(str)

Apex: obj != null
C#: obj != null (or obj?.Property)

### String Operations
Apex: str.contains('x')
C#: str.Contains("x")

Apex: str.toLowerCase()
C#: str.ToLower()

Apex: str.substringAfter('x')
C#: str.Substring(str.IndexOf("x") + 1)

### Collections
Apex: list.add(item)
C#: list.Add(item)

Apex: map.get(key)
C#: dict[key] or dict.TryGetValue(key, out value)

Apex: map.put(key, value)
C#: dict[key] = value

### Exception Handling
Apex: throw new AuraHandledException('msg')
C#: throw new InvalidPluginExecutionException("msg")

### Debug Logging
Apex: System.debug('message')
C#: tracingService.Trace("message")
"""
```

---

## 10. Checklist

- [ ] Object mappings documented
- [ ] Field type mappings complete
- [ ] Trigger to Plugin conversion patterns
- [ ] SOQL to QueryExpression examples
- [ ] Controller to Custom API examples
- [ ] Batch to Azure Function examples
- [ ] Flow to Power Automate mappings
- [ ] Validation to Business Rule patterns
- [ ] AI Service prompts updated
- [ ] Code converter rules added

---

## Document References

| Phase | Document |
|-------|----------|
| Parent | [Phase-4-Python-AI-Service.md](./Phase-4-Python-AI-Service.md) |
| Previous | [Phase-3-Backend-API.md](./Phase-3-Backend-API.md) |
| Next | [Phase-5-Salesforce-Integration.md](./Phase-5-Salesforce-Integration.md) |
