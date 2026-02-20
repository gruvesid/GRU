'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useSearchParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRightLeft,
  Copy,
  Check,
  Loader2,
  Search,
  FileCode,
  AlertTriangle,
  Coins,
  Code2,
  Zap,
  ChevronRight,
  Sparkles,
  Cloud,
  ArrowRight,
  Info,
  Database,
  Layers,
  CheckCircle2,
  XCircle,
  Rocket,
  Filter,
  CheckSquare,
  Square,
  Plus,
  PackagePlus,
  AlertCircle,
} from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { useApi } from '@/hooks/useApi';
import { useConnections } from '@/hooks/useConnections';
import { OrbitLoader } from '@/components/orbit-loader';

// ─── Types ───

type ComponentType = 'apex_class' | 'trigger' | 'flow' | 'lwc' | 'aura';
type ConverterMode = 'code' | 'schema';

interface ComponentItem {
  id: string;
  name: string;
  type: ComponentType;
  label: string;
  code?: string;
  apiVersion?: string;
  status?: string;
}

interface OrgInfo {
  orgName: string;
  instanceUrl: string;
  targetCrmId: string | null;
}

interface TokenUsage {
  input_tokens: number;
  output_tokens: number;
  model: string;
}

interface SchemaField {
  name: string;
  label: string;
  type: string;
  custom: boolean;
  required: boolean;
  unique: boolean;
  length?: number;
  referenceTo?: string;
  picklistValues?: any[];
  formula?: string;
}

interface SchemaObject {
  name: string;
  label: string;
  custom: boolean;
  fieldCount: number;
  fields: SchemaField[];
}

interface ObjectMapping {
  salesforceObject: string;
  targetObject: string;
  targetObjectLabel: string;
  notes: string | null;
  requiresCustom: boolean;
}

interface FieldTypeMapping {
  salesforceType: string;
  targetType: string;
  notes: string | null;
}

interface DeployResult {
  success: boolean;
  entityCreated: boolean;
  fieldsCreated: number;
  fieldsErrored: number;
  errors: string[];
  details: { field: string; status: string; error?: string }[];
}

// ─── Pricing ───

const MODEL_PRICING: Record<string, { input: number; output: number }> = {
  'gpt-4o': { input: 2.5, output: 10 },
  'gpt-4o-mini': { input: 0.15, output: 0.6 },
  'gpt-4-turbo': { input: 10, output: 30 },
  'gpt-4': { input: 30, output: 60 },
  'gpt-3.5-turbo': { input: 0.5, output: 1.5 },
  'claude-opus-4-20250514': { input: 15, output: 75 },
  'claude-sonnet-4-20250514': { input: 3, output: 15 },
  'claude-haiku-3-5-20241022': { input: 0.8, output: 4 },
  'command-r-plus-08-2024': { input: 2.5, output: 10 },
  'command-r-08-2024': { input: 0.15, output: 0.6 },
  'gemini-1.5-pro': { input: 1.25, output: 5 },
  'gemini-1.5-flash': { input: 0.075, output: 0.3 },
  'gemini-2.0-flash': { input: 0.1, output: 0.4 },
};

function calculateCost(usage: TokenUsage) {
  const pricing = MODEL_PRICING[usage.model] || { input: 1, output: 2 };
  const inputCost = (usage.input_tokens / 1_000_000) * pricing.input;
  const outputCost = (usage.output_tokens / 1_000_000) * pricing.output;
  return { inputCost, outputCost, totalCost: inputCost + outputCost };
}

// ─── Constants ───

const TYPE_LABELS: Record<ComponentType, string> = {
  apex_class: 'Apex Classes',
  trigger: 'Triggers',
  flow: 'Flows',
  lwc: 'LWC',
  aura: 'Aura',
};

const TYPE_ICONS: Record<ComponentType, string> = {
  apex_class: 'CLS',
  trigger: 'TRG',
  flow: 'FLW',
  lwc: 'LWC',
  aura: 'AUR',
};

const TYPE_COLORS: Record<ComponentType, { bg: string; text: string; border: string; dot: string }> = {
  apex_class: { bg: 'bg-blue-500/10', text: 'text-blue-600 dark:text-blue-400', border: 'border-blue-500/20', dot: 'bg-blue-500' },
  trigger: { bg: 'bg-amber-500/10', text: 'text-amber-600 dark:text-amber-400', border: 'border-amber-500/20', dot: 'bg-amber-500' },
  flow: { bg: 'bg-emerald-500/10', text: 'text-emerald-600 dark:text-emerald-400', border: 'border-emerald-500/20', dot: 'bg-emerald-500' },
  lwc: { bg: 'bg-purple-500/10', text: 'text-purple-600 dark:text-purple-400', border: 'border-purple-500/20', dot: 'bg-purple-500' },
  aura: { bg: 'bg-pink-500/10', text: 'text-pink-600 dark:text-pink-400', border: 'border-pink-500/20', dot: 'bg-pink-500' },
};

const TARGET_CRM_LABELS: Record<string, { label: string; language: string }> = {
  dynamics365: { label: 'Dynamics 365', language: 'C#' },
  hubspot: { label: 'HubSpot', language: 'JavaScript' },
  zoho: { label: 'Zoho CRM', language: 'Deluge' },
  pipedrive: { label: 'Pipedrive', language: 'JavaScript' },
  freshsales: { label: 'Freshsales', language: 'JavaScript' },
};

// ─── Mapping Helpers ───

function getD365ObjectMapping(sfName: string, dbMappings: ObjectMapping[]) {
  const found = dbMappings.find((m) => m.salesforceObject === sfName);
  if (found) return { entity: found.targetObject, label: found.targetObjectLabel, isCustom: found.requiresCustom, notes: found.notes };
  // Fallback: custom objects get new_ prefix
  const baseName = sfName.replace(/__c$/, '').toLowerCase();
  return { entity: `new_${baseName}`, label: sfName, isCustom: true, notes: 'Auto-mapped (custom object)' };
}

function getD365FieldTypeMapping(sfType: string, dbMappings: FieldTypeMapping[]) {
  const found = dbMappings.find((m) => m.salesforceType === sfType.toLowerCase());
  if (found) return { targetType: found.targetType, notes: found.notes };
  return { targetType: 'SingleLine.Text', notes: 'Manual mapping required' };
}

// ─── Flow Code Builder ───

function buildFlowCode(flow: any): string {
  const lines: string[] = [];
  const name = flow.name || flow.label || 'Unknown';

  lines.push(`// ─── Flow: ${name} ───`);
  lines.push(`// Type: ${flow.processType || 'Unknown'}  |  Status: ${flow.status || 'Unknown'}  |  Trigger: ${flow.triggerType || 'None'}`);
  if (flow.description) lines.push(`// Description: ${flow.description}`);
  if (flow.lastModifiedDate) lines.push(`// Last Modified: ${flow.lastModifiedDate}`);
  lines.push('');

  const def = flow.definition;
  if (!def) {
    lines.push('// No flow definition available.');
    lines.push('// Re-extract metadata to fetch full flow logic.');
    return lines.join('\n');
  }

  // Start element
  if (def.start) {
    lines.push('// ─── START ───');
    lines.push(JSON.stringify(def.start, null, 2));
    lines.push('');
  }

  // Variables
  if (def.variables?.length) {
    lines.push(`// ─── VARIABLES (${def.variables.length}) ───`);
    lines.push(JSON.stringify(def.variables, null, 2));
    lines.push('');
  }

  // Formulas
  if (def.formulas?.length) {
    lines.push(`// ─── FORMULAS (${def.formulas.length}) ───`);
    lines.push(JSON.stringify(def.formulas, null, 2));
    lines.push('');
  }

  // Decisions
  if (def.decisions?.length) {
    lines.push(`// ─── DECISIONS (${def.decisions.length}) ───`);
    lines.push(JSON.stringify(def.decisions, null, 2));
    lines.push('');
  }

  // Assignments
  if (def.assignments?.length) {
    lines.push(`// ─── ASSIGNMENTS (${def.assignments.length}) ───`);
    lines.push(JSON.stringify(def.assignments, null, 2));
    lines.push('');
  }

  // Record Lookups
  if (def.recordLookups?.length) {
    lines.push(`// ─── RECORD LOOKUPS (${def.recordLookups.length}) ───`);
    lines.push(JSON.stringify(def.recordLookups, null, 2));
    lines.push('');
  }

  // Record Creates
  if (def.recordCreates?.length) {
    lines.push(`// ─── RECORD CREATES (${def.recordCreates.length}) ───`);
    lines.push(JSON.stringify(def.recordCreates, null, 2));
    lines.push('');
  }

  // Record Updates
  if (def.recordUpdates?.length) {
    lines.push(`// ─── RECORD UPDATES (${def.recordUpdates.length}) ───`);
    lines.push(JSON.stringify(def.recordUpdates, null, 2));
    lines.push('');
  }

  // Record Deletes
  if (def.recordDeletes?.length) {
    lines.push(`// ─── RECORD DELETES (${def.recordDeletes.length}) ───`);
    lines.push(JSON.stringify(def.recordDeletes, null, 2));
    lines.push('');
  }

  // Action Calls
  if (def.actionCalls?.length) {
    lines.push(`// ─── ACTION CALLS (${def.actionCalls.length}) ───`);
    lines.push(JSON.stringify(def.actionCalls, null, 2));
    lines.push('');
  }

  // Loops
  if (def.loops?.length) {
    lines.push(`// ─── LOOPS (${def.loops.length}) ───`);
    lines.push(JSON.stringify(def.loops, null, 2));
    lines.push('');
  }

  // Screens
  if (def.screens?.length) {
    lines.push(`// ─── SCREENS (${def.screens.length}) ───`);
    lines.push(JSON.stringify(def.screens, null, 2));
    lines.push('');
  }

  // Subflows
  if (def.subflows?.length) {
    lines.push(`// ─── SUBFLOWS (${def.subflows.length}) ───`);
    lines.push(JSON.stringify(def.subflows, null, 2));
    lines.push('');
  }

  // Waits
  if (def.waits?.length) {
    lines.push(`// ─── WAITS (${def.waits.length}) ───`);
    lines.push(JSON.stringify(def.waits, null, 2));
    lines.push('');
  }

  // Process Metadata Values
  if (def.processMetadataValues?.length) {
    lines.push(`// ─── PROCESS METADATA VALUES (${def.processMetadataValues.length}) ───`);
    lines.push(JSON.stringify(def.processMetadataValues, null, 2));
    lines.push('');
  }

  // If nothing was found in definition
  if (lines.length <= 5) {
    lines.push('// Flow definition is empty — this flow may have no elements.');
  }

  return lines.join('\n');
}

// ─── Deployability ───

const DEPLOYABLE_D365_TYPES = new Set([
  'SingleLine.Text', 'SingleLine.Email', 'SingleLine.Phone', 'SingleLine.URL',
  'Multiple Lines of Text', 'Whole Number', 'Floating Point Number',
  'Decimal Number', 'Currency', 'Two Options', 'Date Only', 'Date and Time',
]);

// ─── Component ───

export default function CodeConverterPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const orgId = params.orgId as string;
  const urlPlanId = searchParams.get('planId');
  const { apiFetch, isReady } = useApi();
  const { hasLLM, loading: connectionsLoading } = useConnections();

  // Shared state
  const [orgInfo, setOrgInfo] = useState<OrgInfo | null>(null);
  const [loadingMetadata, setLoadingMetadata] = useState(true);
  const [mode, setMode] = useState<ConverterMode>('code');

  // Code mode state
  const [components, setComponents] = useState<ComponentItem[]>([]);
  const [selectedType, setSelectedType] = useState<ComponentType | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedComponent, setSelectedComponent] = useState<ComponentItem | null>(null);
  const [convertedCode, setConvertedCode] = useState<string | null>(null);
  const [conversionNotes, setConversionNotes] = useState<string[]>([]);
  const [converting, setConverting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [targetInfo, setTargetInfo] = useState<{ language: string; crm: string } | null>(null);
  const [tokenUsage, setTokenUsage] = useState<TokenUsage | null>(null);

  // Schema mode state
  const [schemaObjects, setSchemaObjects] = useState<SchemaObject[]>([]);
  const [selectedObject, setSelectedObject] = useState<SchemaObject | null>(null);
  const [objectSearch, setObjectSearch] = useState('');
  const [objectMappings, setObjectMappings] = useState<ObjectMapping[]>([]);
  const [fieldTypeMappings, setFieldTypeMappings] = useState<FieldTypeMapping[]>([]);

  // Deploy state
  const [deployDialogOpen, setDeployDialogOpen] = useState(false);
  const [deploying, setDeploying] = useState(false);
  const [deployResult, setDeployResult] = useState<DeployResult | null>(null);

  // Field selection & overrides (schema mode)
  const [selectedFields, setSelectedFields] = useState<Set<string>>(new Set());
  const [fieldNameOverrides, setFieldNameOverrides] = useState<Record<string, string>>({});
  const [showOnlyDeployable, setShowOnlyDeployable] = useState(false);


  // Track last auto-selected object to prevent field reset on re-render
  const lastAutoSelectedObject = useRef<string | null>(null);

  // Add to Plan state
  const [planDialogOpen, setPlanDialogOpen] = useState(false);
  const [planDialogMode, setPlanDialogMode] = useState<'schema' | 'code'>('schema');
  const [existingPlans, setExistingPlans] = useState<{ id: string; name: string; status: string; totalItems: number }[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState<string | ''>('');
  const [newPlanName, setNewPlanName] = useState('');
  const [newPlanDesc, setNewPlanDesc] = useState('');
  const [creatingNewPlan, setCreatingNewPlan] = useState(false);
  const [addingToPlan, setAddingToPlan] = useState(false);

  const targetCrm = orgInfo?.targetCrmId
    ? TARGET_CRM_LABELS[orgInfo.targetCrmId] || { label: orgInfo.targetCrmId, language: 'C#' }
    : { label: 'Dynamics 365', language: 'C#' };

  // ─── Load Data ───

  const loadData = useCallback(async () => {
    try {
      const [orgData, metaData, schemaMappings] = await Promise.all([
        apiFetch(`/api/orgs/${orgId}`),
        apiFetch(`/api/orgs/${orgId}/metadata`).catch(() => null),
        apiFetch(`/api/orgs/${orgId}/schema-mappings`).catch(() => null),
      ]);

      setOrgInfo({
        orgName: orgData.orgName || orgData.orgId || 'Unknown',
        instanceUrl: orgData.instanceUrl || '',
        targetCrmId: orgData.targetCrmId || null,
      });

      if (schemaMappings) {
        setObjectMappings(schemaMappings.objectMappings || []);
        setFieldTypeMappings(schemaMappings.fieldTypeMappings || []);
      }

      if (metaData?.metadata) {
        const md = metaData.metadata;
        const items: ComponentItem[] = [];

        // Build code components
        for (const cls of md.apexClasses || []) {
          items.push({ id: cls.id || cls.name, name: cls.name, type: 'apex_class', label: cls.name, code: cls.body || '// No source code available', apiVersion: cls.apiVersion, status: cls.status });
        }
        for (const trg of md.apexTriggers || []) {
          items.push({ id: trg.id || trg.name, name: trg.name, type: 'trigger', label: `${trg.name} (${trg.tableEnumOrId || 'Unknown'})`, code: trg.body || '// No source code available', apiVersion: trg.apiVersion, status: trg.status });
        }
        for (const flow of md.flows || []) {
          const flowCode = buildFlowCode(flow);
          items.push({ id: flow.id || flow.name, name: flow.name || flow.label, type: 'flow', label: flow.label || flow.name, code: flowCode, status: flow.status });
        }
        for (const lwc of md.lwcComponents || []) {
          let code = '';
          if (lwc.files && lwc.files.length > 0) {
            code = lwc.files.map((f: any) => `// ─── ${f.filePath || 'file'} ───\n${f.source || '// Empty file'}`).join('\n\n');
          } else {
            code = `// Lightning Web Component: ${lwc.developerName}\n// No source files available`;
          }
          items.push({ id: lwc.id || lwc.developerName, name: lwc.developerName, type: 'lwc', label: lwc.masterLabel || lwc.developerName, code, apiVersion: lwc.apiVersion });
        }
        for (const aura of md.auraComponents || []) {
          let code = '';
          if (aura.files && aura.files.length > 0) {
            code = aura.files.map((f: any) => `// ─── ${f.defType || 'file'} (${f.format || ''}) ───\n${f.source || '// Empty file'}`).join('\n\n');
          } else {
            code = `// Aura Component: ${aura.developerName}\n// No source files available`;
          }
          items.push({ id: aura.id || aura.developerName, name: aura.developerName, type: 'aura', label: aura.masterLabel || aura.developerName, code, apiVersion: aura.apiVersion });
        }
        setComponents(items);

        // Build schema objects
        const objects: SchemaObject[] = (md.objects || []).map((obj: any) => ({
          name: obj.name,
          label: obj.label || obj.name,
          custom: !!obj.custom,
          fieldCount: obj.fieldCount || (obj.fields || []).length,
          fields: (obj.fields || []).map((f: any) => ({
            name: f.name,
            label: f.label || f.name,
            type: f.type || 'string',
            custom: !!f.custom,
            required: !!f.required,
            unique: !!f.unique,
            length: f.length,
            referenceTo: f.referenceTo,
            picklistValues: f.picklistValues,
            formula: f.formula,
          })),
        }));
        setSchemaObjects(objects);
      }
    } catch (error) {
      console.error('Failed to load data:', error);
    } finally {
      setLoadingMetadata(false);
    }
  }, [apiFetch, orgId]);

  useEffect(() => {
    if (!isReady) return;
    loadData();
  }, [isReady, loadData]);

  // ─── Code Mode Logic ───

  const filteredComponents = components.filter((c) => {
    const matchesType = selectedType === 'all' || c.type === selectedType;
    const matchesSearch = !searchQuery || (c.name || '').toLowerCase().includes(searchQuery.toLowerCase()) || (c.label || '').toLowerCase().includes(searchQuery.toLowerCase());
    return matchesType && matchesSearch;
  });

  const typeCounts = components.reduce((acc, c) => { acc[c.type] = (acc[c.type] || 0) + 1; return acc; }, {} as Record<string, number>);

  const handleConvert = async () => {
    if (!selectedComponent || !selectedComponent.code) return;
    setConverting(true);
    setConvertedCode(null);
    setConversionNotes([]);
    setTargetInfo(null);
    setTokenUsage(null);

    try {
      const result = await apiFetch(`/api/orgs/${orgId}/migrate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: selectedComponent.code,
          componentType: selectedComponent.type === 'apex_class' ? 'class' : selectedComponent.type,
        }),
      });
      setConvertedCode(result.convertedCode || '// No conversion result');
      setConversionNotes(result.notes || []);
      setTargetInfo({ language: result.targetLanguage || targetCrm.language, crm: result.targetCrm || targetCrm.label });
      if (result.usage) setTokenUsage(result.usage);
    } catch (error: any) {
      setConvertedCode(`// Conversion failed\n// Error: ${error.message || 'Unknown error'}`);
      setConversionNotes([error.message || 'Conversion failed']);
    } finally {
      setConverting(false);
    }
  };

  const handleCopy = async () => {
    if (!convertedCode) return;
    try {
      await navigator.clipboard.writeText(convertedCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = convertedCode;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  // ─── Schema Mode Logic ───

  const filteredObjects = schemaObjects.filter((obj) => {
    if (!objectSearch) return true;
    const q = objectSearch.toLowerCase();
    return (obj.name || '').toLowerCase().includes(q) || (obj.label || '').toLowerCase().includes(q);
  });

  const standardObjectCount = schemaObjects.filter((o) => !o.custom).length;
  const customObjectCount = schemaObjects.filter((o) => o.custom).length;

  // ─── Field Deployability & Selection Helpers ───

  const isFieldDeployable = useCallback((field: SchemaField): boolean => {
    const mapping = getD365FieldTypeMapping(field.type, fieldTypeMappings);
    return DEPLOYABLE_D365_TYPES.has(mapping.targetType);
  }, [fieldTypeMappings]);

  const getEffectiveAttrName = useCallback((field: SchemaField): string => {
    if (fieldNameOverrides[field.name]) return fieldNameOverrides[field.name];
    return field.custom
      ? `new_${(field.name || '').replace(/__c$/, '').toLowerCase()}`
      : (field.name || '').toLowerCase();
  }, [fieldNameOverrides]);

  const displayFields = selectedObject
    ? (showOnlyDeployable
        ? selectedObject.fields.filter(isFieldDeployable)
        : selectedObject.fields)
    : [];

  const deployableCount = selectedObject?.fields.filter(isFieldDeployable).length || 0;
  const selectedCount = selectedFields.size;

  // Auto-select deployable fields only when a different object is chosen
  useEffect(() => {
    if (!selectedObject) {
      setSelectedFields(new Set());
      setFieldNameOverrides({});
      lastAutoSelectedObject.current = null;
      return;
    }
    // Skip if the same object is already selected (prevents reset on dialog open/close)
    if (lastAutoSelectedObject.current === selectedObject.name) return;
    lastAutoSelectedObject.current = selectedObject.name;

    const deployable = new Set(
      selectedObject.fields.filter((f) => {
        const mapping = getD365FieldTypeMapping(f.type, fieldTypeMappings);
        return DEPLOYABLE_D365_TYPES.has(mapping.targetType);
      }).map((f) => f.name)
    );
    setSelectedFields(deployable);
    setFieldNameOverrides({});
    setShowOnlyDeployable(false);
  }, [selectedObject, fieldTypeMappings]);

  const toggleField = (fieldName: string) => {
    setSelectedFields((prev) => {
      const next = new Set(prev);
      next.has(fieldName) ? next.delete(fieldName) : next.add(fieldName);
      return next;
    });
  };

  const selectAllVisible = () => {
    setSelectedFields(new Set(displayFields.map((f) => f.name)));
  };

  const selectNone = () => {
    setSelectedFields(new Set());
  };

  const handleAttrNameChange = (fieldName: string, value: string) => {
    setFieldNameOverrides((prev) => ({ ...prev, [fieldName]: value }));
  };

  // ─── Deploy ───

  const handleDeploy = async () => {
    if (!selectedObject || selectedFields.size === 0) return;
    setDeployDialogOpen(true);
    setDeploying(true);
    setDeployResult(null);

    const mapping = getD365ObjectMapping(selectedObject.name, objectMappings);
    const fields = selectedObject.fields
      .filter((f) => selectedFields.has(f.name))
      .map((f) => ({
        salesforceName: f.name,
        salesforceType: f.type,
        targetAttribute: getEffectiveAttrName(f),
        targetType: getD365FieldTypeMapping(f.type, fieldTypeMappings).targetType,
        required: f.required,
        length: f.length,
      }));

    try {
      const result = await apiFetch(`/api/dynamics/deploy-schema`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orgId,
          entityLogicalName: mapping.entity,
          entityDisplayName: selectedObject.label,
          entitySchemaName: mapping.entity.charAt(0).toUpperCase() + mapping.entity.slice(1),
          isCustomEntity: mapping.isCustom,
          fields,
        }),
      });
      setDeployResult(result);
    } catch (error: any) {
      setDeployResult({
        success: false,
        entityCreated: false,
        fieldsCreated: 0,
        fieldsErrored: fields.length,
        errors: [error.message || 'Deployment failed'],
        details: [],
      });
    } finally {
      setDeploying(false);
    }
  };

  // ─── Add to Plan ───

  const openAddToPlan = async (planMode: 'schema' | 'code') => {
    setPlanDialogMode(planMode);
    setPlanDialogOpen(true);
    setSelectedPlanId('');
    setNewPlanName('');
    setNewPlanDesc('');
    setCreatingNewPlan(false);
    // Fetch existing draft plans
    try {
      const data = await apiFetch(`/api/orgs/${orgId}/plans`);
      const drafts = (data.plans || []).filter((p: any) => p.status === 'draft');
      setExistingPlans(drafts);
      // Auto-select plan from URL param if present
      if (urlPlanId && drafts.some((p: any) => p.id === urlPlanId)) {
        setSelectedPlanId(urlPlanId);
      }
    } catch {
      setExistingPlans([]);
    }
  };

  const handleAddToPlan = async () => {
    setAddingToPlan(true);
    try {
      let targetPlanId = selectedPlanId;

      // Create new plan if needed
      if (creatingNewPlan || !targetPlanId) {
        if (!newPlanName.trim()) {
          alert('Please enter a plan name');
          setAddingToPlan(false);
          return;
        }
        const planData = await apiFetch(`/api/orgs/${orgId}/plans`, {
          method: 'POST',
          body: JSON.stringify({ name: newPlanName.trim(), description: newPlanDesc.trim() || undefined }),
        });
        targetPlanId = planData.plan.id;
      }

      // Build the item config based on mode
      let itemPayload: any;

      if (planDialogMode === 'schema' && selectedObject) {
        const mapping = getD365ObjectMapping(selectedObject.name, objectMappings);
        const fields = selectedObject.fields
          .filter((f) => selectedFields.has(f.name))
          .map((f) => ({
            sfFieldName: f.name,
            salesforceType: f.type,
            logicalName: getEffectiveAttrName(f),
            d365Type: getD365FieldTypeMapping(f.type, fieldTypeMappings).targetType,
            required: f.required,
            length: f.length,
          }));

        itemPayload = {
          item_type: 'schema',
          item_name: selectedObject.name,
          config: {
            entityLogicalName: mapping.entity,
            entityDisplayName: selectedObject.label,
            entitySchemaName: mapping.entity.charAt(0).toUpperCase() + mapping.entity.slice(1),
            isCustomEntity: mapping.isCustom,
            fields,
          },
        };
      } else if (planDialogMode === 'code' && selectedComponent && convertedCode) {
        itemPayload = {
          item_type: 'code',
          item_name: selectedComponent.name,
          config: {
            componentName: selectedComponent.name,
            componentType: selectedComponent.type,
            sourceCode: selectedComponent.code?.substring(0, 5000),
            convertedCode: convertedCode.substring(0, 10000),
            targetLanguage: targetCrm.language,
          },
        };
      } else {
        alert('Nothing to add. Select fields or convert code first.');
        setAddingToPlan(false);
        return;
      }

      await apiFetch(`/api/orgs/${orgId}/plans/${targetPlanId}/items`, {
        method: 'POST',
        body: JSON.stringify(itemPayload),
      });

      setPlanDialogOpen(false);

      // If opened from plan detail page, redirect back
      if (urlPlanId && targetPlanId === urlPlanId) {
        router.push(`/orgs/${orgId}/deployments/${urlPlanId}`);
      } else {
        alert(`Added to deployment plan successfully!`);
      }
    } catch (err: any) {
      console.error('Add to plan error:', err);
      const msg = err.message || 'Failed to add to plan';
      alert(`Error: ${msg}`);
    } finally {
      setAddingToPlan(false);
    }
  };

  // ─── Render ───

  if (loadingMetadata) {
    return (
      <div className="flex flex-col items-center justify-center h-full">
        <OrbitLoader size="md" text="Loading metadata..." />
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-background">
      {/* Plan context banner */}
      {urlPlanId && (
        <div className="shrink-0 bg-blue-500/10 border-b border-blue-500/20 px-4 py-2 flex items-center justify-between">
          <p className="text-xs text-blue-600 dark:text-blue-400">
            <span className="font-medium">Adding to deployment plan</span> — Select items below, then use "Add to Plan" to add them
          </p>
          <Button
            variant="ghost"
            size="sm"
            className="h-6 text-xs text-blue-600 dark:text-blue-400 hover:text-blue-700"
            onClick={() => router.push(`/orgs/${orgId}/deployments/${urlPlanId}`)}
          >
            <ArrowLeft className="mr-1 h-3 w-3" /> Back to Plan
          </Button>
        </div>
      )}
      {/* LLM not configured banner */}
      {!connectionsLoading && !hasLLM && (
        <div className="shrink-0 border-b border-amber-300 bg-amber-50/50 dark:bg-amber-900/10 px-4 py-2 flex items-center gap-2">
          <AlertCircle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
          <p className="text-xs text-amber-700 dark:text-amber-400">
            Code Converter requires an LLM.{' '}
            <Link href="/llm" className="font-semibold underline">Connect an LLM</Link> in the sidebar to convert code.
          </p>
        </div>
      )}

      {/* ─── Top Toolbar ─── */}
      <div className="converter-toolbar shrink-0">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 px-3 sm:px-4 py-2.5">
          <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0 rounded-lg min-h-[44px] min-w-[44px] sm:h-8 sm:w-8 sm:min-h-0 sm:min-w-0" asChild>
            <Link href={`/orgs/${orgId}`}>
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3 flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center">
                {mode === 'code' ? <Code2 className="h-4 w-4 text-primary" /> : <Database className="h-4 w-4 text-primary" />}
              </div>
              <div>
                <h1 className="text-sm font-semibold leading-tight">
                  {mode === 'code' ? 'Code Converter' : 'Schema Mapping'}
                </h1>
                {orgInfo && (
                  <p className="text-[11px] text-muted-foreground leading-tight">{orgInfo.orgName}</p>
                )}
              </div>
            </div>

            {/* Code/Schema Toggle */}
            <div className="flex items-center bg-muted rounded-lg p-0.5 ml-3">
              <button
                onClick={() => setMode('code')}
                className={cn(
                  'flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all',
                  mode === 'code'
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <Code2 className="h-3.5 w-3.5" />
                Code
              </button>
              <button
                onClick={() => setMode('schema')}
                className={cn(
                  'flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all',
                  mode === 'schema'
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <Database className="h-3.5 w-3.5" />
                Schema
              </button>
              <Link
                href={`/orgs/${orgId}/deployments`}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all text-muted-foreground hover:text-foreground"
              >
                <Rocket className="h-3.5 w-3.5" />
                Deployment Plans
              </Link>
            </div>

            {/* Source → Target Flow Indicator (code mode only) */}
            {mode === 'code' && (
              <div className="hidden md:flex items-center gap-2 ml-4 px-3 py-1.5 rounded-full bg-muted/50 border border-border/50">
                <div className="flex items-center gap-1.5">
                  <Cloud className="h-3.5 w-3.5 text-blue-500" />
                  <span className="text-xs font-medium">Salesforce Apex</span>
                </div>
                <ArrowRight className="h-3 w-3 text-muted-foreground" />
                <div className="flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-emerald-500" />
                  <span className="text-xs font-medium">{targetCrm.label} {targetCrm.language}</span>
                </div>
              </div>
            )}
          </div>

          {/* Convert Action (code mode) */}
          {mode === 'code' && (
            <Button
              onClick={handleConvert}
              disabled={!selectedComponent || converting}
              size="sm"
              className="shrink-0 gap-2 converter-btn-convert"
            >
              {converting ? (
                <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Converting...</>
              ) : (
                <><Zap className="h-3.5 w-3.5" /> Convert</>
              )}
            </Button>
          )}
        </div>
      </div>

      {/* ─── Main Content: Split Panels ─── */}
      <div className="flex-1 flex min-h-0 overflow-x-auto overflow-y-hidden">

        {mode === 'code' ? (
          <>
            {/* ═══════════════════ CODE MODE ═══════════════════ */}

            {/* LEFT: Source Panel */}
            <div className="flex flex-col converter-panel-width border-r">
              <div className="flex items-center justify-between px-3 py-1.5 bg-muted/40 border-b shrink-0">
                <div className="flex items-center gap-2">
                  <div className="h-2 w-2 rounded-full bg-blue-500" />
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Source</span>
                </div>
                <span className="text-[11px] text-muted-foreground">{components.length} components</span>
              </div>

              {/* Search + Filters */}
              <div className="px-3 py-2.5 border-b bg-card/50 space-y-2 shrink-0">
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  <Input placeholder="Search components..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="h-8 pl-8 text-xs bg-background" />
                </div>
                <div className="flex gap-1 flex-wrap">
                  <button onClick={() => setSelectedType('all')} className={cn('converter-filter-pill', selectedType === 'all' && 'converter-filter-pill-active')}>
                    All <span className="converter-filter-count">{components.length}</span>
                  </button>
                  {(Object.keys(TYPE_LABELS) as ComponentType[]).map((type) =>
                    typeCounts[type] ? (
                      <button key={type} onClick={() => setSelectedType(type)} className={cn('converter-filter-pill', selectedType === type && 'converter-filter-pill-active')}>
                        <span className={cn('h-1.5 w-1.5 rounded-full', TYPE_COLORS[type].dot)} />
                        {TYPE_LABELS[type]}
                        <span className="converter-filter-count">{typeCounts[type]}</span>
                      </button>
                    ) : null
                  )}
                </div>
              </div>

              {/* Component List + Code Split */}
              <div className="flex-1 flex min-h-0">
                <div className="w-60 border-r overflow-auto shrink-0 converter-sidebar">
                  {filteredComponents.length === 0 ? (
                    <div className="p-6 text-center">
                      <div className="h-12 w-12 rounded-xl bg-muted flex items-center justify-center mx-auto mb-3">
                        <FileCode className="h-6 w-6 text-muted-foreground" />
                      </div>
                      <p className="text-xs text-muted-foreground font-medium">
                        {components.length === 0 ? 'No metadata extracted yet' : 'No matching components'}
                      </p>
                    </div>
                  ) : (
                    filteredComponents.map((comp) => {
                      const isSelected = selectedComponent?.id === comp.id && selectedComponent?.type === comp.type;
                      const colors = TYPE_COLORS[comp.type];
                      return (
                        <button
                          key={`${comp.type}-${comp.id}`}
                          onClick={() => { setSelectedComponent(comp); setConvertedCode(null); setConversionNotes([]); setTokenUsage(null); }}
                          className={cn('converter-component-item group', isSelected && 'converter-component-item-active')}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className={cn('shrink-0 inline-flex items-center justify-center h-5 px-1.5 rounded text-[10px] font-bold border', colors.bg, colors.text, colors.border)}>
                              {TYPE_ICONS[comp.type]}
                            </span>
                            <span className="text-xs font-medium truncate">{comp.name || comp.label || comp.id}</span>
                          </div>
                          <ChevronRight className={cn('h-3 w-3 shrink-0 text-muted-foreground/40 transition-all group-hover:text-muted-foreground group-hover:translate-x-0.5', isSelected && 'text-primary')} />
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Source Code View */}
                <div className="flex-1 min-w-0 flex flex-col">
                  {selectedComponent ? (
                    <>
                      <div className="flex items-center gap-2 px-3 py-1.5 border-b bg-[#1e1e1e] shrink-0">
                        <FileCode className="h-3.5 w-3.5 text-blue-400" />
                        <span className="text-xs text-[#d4d4d4]/80 font-mono">
                          {selectedComponent.name}
                          {selectedComponent.type === 'apex_class' ? '.cls' : selectedComponent.type === 'trigger' ? '.trigger' : selectedComponent.type === 'lwc' ? '.js' : selectedComponent.type === 'aura' ? '.cmp' : ''}
                        </span>
                        {selectedComponent.apiVersion && (
                          <Badge variant="outline" className="h-4 text-[9px] px-1 border-[#424242] text-[#888] bg-transparent ml-auto">v{selectedComponent.apiVersion}</Badge>
                        )}
                      </div>
                      <div className="flex-1 overflow-auto">
                        <pre className="code-block p-0 h-full overflow-auto">
                          <code className="converter-code-lines">
                            {(selectedComponent.code || '// No source code available').split('\n').map((line, i) => (
                              <div key={i} className="converter-code-line">
                                <span className="converter-line-number">{i + 1}</span>
                                <span className="converter-line-content">{line || ' '}</span>
                              </div>
                            ))}
                          </code>
                        </pre>
                      </div>
                    </>
                  ) : (
                    <div className="flex-1 flex items-center justify-center bg-[#1e1e1e]">
                      <div className="text-center px-8">
                        <div className="h-16 w-16 rounded-2xl bg-[#2d2d2d] flex items-center justify-center mx-auto mb-4">
                          <FileCode className="h-8 w-8 text-[#555]" />
                        </div>
                        <p className="text-sm text-[#888] font-medium">Select a component</p>
                        <p className="text-xs text-[#555] mt-1.5">Choose from the sidebar to view its source code</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* RIGHT: Target Panel */}
            <div className="flex-1 flex flex-col min-w-0">
              <div className="flex items-center justify-between px-3 py-1.5 bg-muted/40 border-b shrink-0">
                <div className="flex items-center gap-2">
                  <div className="h-2 w-2 rounded-full bg-emerald-500" />
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Target</span>
                  <Badge variant="outline" className="h-4 text-[10px] px-1.5 font-mono">{targetInfo?.language || targetCrm.language}</Badge>
                </div>
                {convertedCode && (
                  <div className="flex items-center gap-1">
                    <Button variant="ghost" size="sm" className="h-6 text-[11px] gap-1 px-2 hover:bg-accent" onClick={handleCopy}>
                      {copied ? (<><Check className="h-3 w-3 text-emerald-500" /> Copied!</>) : (<><Copy className="h-3 w-3" /> Copy code</>)}
                    </Button>
                    <Button variant="ghost" size="sm" className="h-6 text-[11px] gap-1 px-2 hover:bg-accent text-blue-500 hover:text-blue-600" onClick={() => openAddToPlan('code')}>
                      <PackagePlus className="h-3 w-3" /> Add to Plan
                    </Button>
                  </div>
                )}
              </div>

              <div className="flex-1 flex flex-col min-h-0">
                {converting ? (
                  <div className="flex-1 flex items-center justify-center bg-[#1e1e1e]">
                    <div className="text-center">
                      <OrbitLoader size="lg" text="" />
                      <p className="text-sm text-[#ccc] font-medium mt-4">Converting to {targetCrm.language}...</p>
                      <p className="text-xs text-[#666] mt-1">AI is analyzing and transforming your code</p>
                      <div className="mt-6 w-72 space-y-2 mx-auto">
                        <div className="h-2.5 rounded-full animate-shimmer" />
                        <div className="h-2.5 rounded-full animate-shimmer w-4/5" />
                        <div className="h-2.5 rounded-full animate-shimmer w-3/5" />
                      </div>
                    </div>
                  </div>
                ) : convertedCode ? (
                  <>
                    {tokenUsage && (
                      <div className="shrink-0 px-3 py-2 border-b bg-card/80">
                        <div className="flex items-center gap-3 flex-wrap">
                          <div className="flex items-center gap-1.5">
                            <Coins className="h-3.5 w-3.5 text-amber-500" />
                            <span className="text-[11px] font-semibold text-muted-foreground">Usage</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="converter-usage-chip"><span className="text-muted-foreground">In:</span><span className="font-semibold">{tokenUsage.input_tokens.toLocaleString()}</span></div>
                            <div className="converter-usage-chip"><span className="text-muted-foreground">Out:</span><span className="font-semibold">{tokenUsage.output_tokens.toLocaleString()}</span></div>
                            <div className="converter-usage-chip"><span className="text-muted-foreground">Model:</span><span className="font-semibold font-mono">{tokenUsage.model}</span></div>
                            <div className="converter-usage-chip converter-usage-cost"><span className="text-muted-foreground">Cost:</span><span className="font-bold text-emerald-600 dark:text-emerald-400">${calculateCost(tokenUsage).totalCost.toFixed(4)}</span></div>
                          </div>
                        </div>
                      </div>
                    )}
                    <div className="flex items-center gap-2 px-3 py-1.5 border-b bg-[#1e1e1e] shrink-0">
                      <FileCode className="h-3.5 w-3.5 text-emerald-400" />
                      <span className="text-xs text-[#d4d4d4]/80 font-mono">
                        {selectedComponent?.name || 'output'}
                        {targetCrm.language === 'C#' ? '.cs' : targetCrm.language === 'JavaScript' ? '.js' : targetCrm.language === 'Deluge' ? '.dg' : '.txt'}
                      </span>
                    </div>
                    <div className="flex-1 overflow-auto">
                      <pre className="code-block p-0 h-full overflow-auto">
                        <code className="converter-code-lines">
                          {convertedCode.split('\n').map((line, i) => (
                            <div key={i} className="converter-code-line">
                              <span className="converter-line-number">{i + 1}</span>
                              <span className="converter-line-content">{line || ' '}</span>
                            </div>
                          ))}
                        </code>
                      </pre>
                    </div>
                    {conversionNotes.length > 0 && (
                      <div className="shrink-0 border-t bg-card/80 p-3">
                        <div className="flex items-center gap-1.5 mb-2">
                          <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                          <span className="text-xs font-semibold">Conversion Notes</span>
                          <Badge variant="secondary" className="h-4 text-[10px] px-1.5 ml-1">{conversionNotes.length}</Badge>
                        </div>
                        <div className="space-y-1">
                          {conversionNotes.map((note, i) => (
                            <div key={i} className="flex items-start gap-2 text-xs text-muted-foreground">
                              <Info className="h-3 w-3 shrink-0 mt-0.5 text-blue-500/60" />
                              <span>{note}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="flex-1 flex items-center justify-center bg-[#1e1e1e]">
                    <div className="text-center px-8">
                      <div className="relative mx-auto mb-6 h-20 w-20">
                        <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-blue-500/20 to-emerald-500/20 animate-pulse" />
                        <div className="absolute inset-2 rounded-xl bg-[#2d2d2d] flex items-center justify-center">
                          <ArrowRightLeft className="h-8 w-8 text-[#555]" />
                        </div>
                      </div>
                      <p className="text-sm text-[#aaa] font-medium">
                        {selectedComponent ? 'Ready to convert' : 'Select a component to begin'}
                      </p>
                      <p className="text-xs text-[#555] mt-1.5 max-w-[240px] mx-auto">
                        {selectedComponent
                          ? `Click Convert to transform this ${TYPE_LABELS[selectedComponent.type] || 'component'} to ${targetCrm.language}`
                          : `Choose a component from the sidebar, then convert it to ${targetCrm.language}`}
                      </p>
                      {selectedComponent && (
                        <Button onClick={handleConvert} disabled={converting} size="sm" className="mt-4 gap-2 converter-btn-convert">
                          <Zap className="h-3.5 w-3.5" /> Convert to {targetCrm.language}
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </>
        ) : (
          <>
            {/* ═══════════════════ SCHEMA MODE ═══════════════════ */}

            {/* LEFT: Salesforce Objects */}
            <div className="flex flex-col converter-panel-width border-r">
              {/* Panel Label */}
              <div className="flex items-center justify-between px-3 py-1.5 bg-muted/40 border-b shrink-0">
                <div className="flex items-center gap-2">
                  <div className="h-2 w-2 rounded-full bg-blue-500" />
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Salesforce Objects</span>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="secondary" className="h-4 text-[10px] px-1.5">{standardObjectCount} std</Badge>
                  <Badge variant="outline" className="h-4 text-[10px] px-1.5">{customObjectCount} custom</Badge>
                </div>
              </div>

              {/* Object Search */}
              <div className="px-3 py-2.5 border-b bg-card/50 shrink-0">
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  <Input placeholder="Search objects..." value={objectSearch} onChange={(e) => setObjectSearch(e.target.value)} className="h-8 pl-8 text-xs bg-background" />
                </div>
              </div>

              {/* Object List + Field Table Split */}
              <div className="flex-1 flex min-h-0">
                {/* Object Sidebar */}
                <div className="w-64 border-r overflow-auto shrink-0 converter-sidebar">
                  {filteredObjects.length === 0 ? (
                    <div className="p-6 text-center">
                      <div className="h-12 w-12 rounded-xl bg-muted flex items-center justify-center mx-auto mb-3">
                        <Database className="h-6 w-6 text-muted-foreground" />
                      </div>
                      <p className="text-xs text-muted-foreground font-medium">
                        {schemaObjects.length === 0 ? 'No objects extracted' : 'No matching objects'}
                      </p>
                    </div>
                  ) : (
                    filteredObjects.map((obj) => {
                      const isSelected = selectedObject?.name === obj.name;
                      return (
                        <button
                          key={obj.name}
                          onClick={() => setSelectedObject(obj)}
                          className={cn('converter-component-item group', isSelected && 'converter-component-item-active')}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className={cn(
                              'shrink-0 inline-flex items-center justify-center h-5 px-1.5 rounded text-[10px] font-bold border',
                              obj.custom
                                ? 'bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/20'
                                : 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20'
                            )}>
                              {obj.custom ? 'CST' : 'STD'}
                            </span>
                            <div className="min-w-0">
                              <span className="text-xs font-medium truncate block">{obj.label}</span>
                              {obj.label !== obj.name && (
                                <span className="text-[10px] text-muted-foreground truncate block">{obj.name}</span>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-[10px] text-muted-foreground">{obj.fieldCount}</span>
                            <ChevronRight className={cn('h-3 w-3 text-muted-foreground/40 transition-all group-hover:translate-x-0.5', isSelected && 'text-primary')} />
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Field Table */}
                <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
                  {selectedObject ? (
                    <>
                      <div className="flex items-center gap-2 px-3 py-1.5 border-b bg-card shrink-0">
                        <Layers className="h-3.5 w-3.5 text-blue-500" />
                        <span className="text-xs font-semibold">{selectedObject.label}</span>
                        <Badge variant="outline" className="h-4 text-[10px] px-1.5 font-mono ml-1">{selectedObject.name}</Badge>
                        <span className="text-[11px] text-muted-foreground ml-auto">{selectedObject.fields.length} fields</span>
                      </div>
                      <div className="flex-1 overflow-auto">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead className="text-[11px] h-8">Field Label</TableHead>
                              <TableHead className="text-[11px] h-8">API Name</TableHead>
                              <TableHead className="text-[11px] h-8">Type</TableHead>
                              <TableHead className="text-[11px] h-8 text-center">Req</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {selectedObject.fields.map((field) => (
                              <TableRow key={field.name}>
                                <TableCell className="py-1.5 px-4">
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-xs">{field.label}</span>
                                    {field.custom && <Badge variant="outline" className="h-3.5 text-[8px] px-1">Custom</Badge>}
                                  </div>
                                </TableCell>
                                <TableCell className="py-1.5 px-4">
                                  <span className="text-xs font-mono text-muted-foreground">{field.name}</span>
                                </TableCell>
                                <TableCell className="py-1.5 px-4">
                                  <Badge variant="secondary" className="h-5 text-[10px] px-1.5 font-mono">{field.type}</Badge>
                                </TableCell>
                                <TableCell className="py-1.5 px-4 text-center">
                                  {field.required && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 mx-auto" />}
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </>
                  ) : (
                    <div className="flex-1 flex items-center justify-center">
                      <div className="text-center px-8">
                        <div className="h-16 w-16 rounded-2xl bg-muted flex items-center justify-center mx-auto mb-4">
                          <Layers className="h-8 w-8 text-muted-foreground/40" />
                        </div>
                        <p className="text-sm text-muted-foreground font-medium">Select an object</p>
                        <p className="text-xs text-muted-foreground/60 mt-1.5">Choose from the sidebar to view its fields</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* RIGHT: D365 Mapping Panel */}
            <div className="flex-1 flex flex-col min-w-0">
              {/* Panel Label */}
              <div className="flex items-center justify-between px-3 py-1.5 bg-muted/40 border-b shrink-0">
                <div className="flex items-center gap-2">
                  <div className="h-2 w-2 rounded-full bg-emerald-500" />
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {targetCrm.label} Mapping
                  </span>
                  <Badge variant="outline" className="h-4 text-[10px] px-1.5 font-mono">Dataverse</Badge>
                </div>
              </div>

              {selectedObject ? (
                <div className="flex-1 flex flex-col min-h-0 overflow-auto">
                  {/* Object Mapping Card */}
                  <div className="px-4 py-3 border-b bg-card/50">
                    <div className="flex items-center gap-3">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <Cloud className="h-3.5 w-3.5 text-blue-500" />
                          <span className="text-xs font-semibold">{selectedObject.name}</span>
                        </div>
                        <p className="text-[11px] text-muted-foreground">Salesforce Object</p>
                      </div>
                      <ArrowRight className="h-4 w-4 text-muted-foreground shrink-0" />
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <Sparkles className="h-3.5 w-3.5 text-emerald-500" />
                          <span className="text-xs font-semibold">
                            {getD365ObjectMapping(selectedObject.name, objectMappings).entity}
                          </span>
                          {getD365ObjectMapping(selectedObject.name, objectMappings).isCustom && (
                            <Badge variant="outline" className="h-3.5 text-[8px] px-1 text-orange-600 border-orange-400">Custom</Badge>
                          )}
                        </div>
                        <p className="text-[11px] text-muted-foreground">D365 Entity</p>
                      </div>
                    </div>
                    {getD365ObjectMapping(selectedObject.name, objectMappings).notes && (
                      <div className="flex items-start gap-1.5 mt-2 p-2 rounded bg-muted/50">
                        <Info className="h-3 w-3 shrink-0 mt-0.5 text-blue-500/60" />
                        <span className="text-[11px] text-muted-foreground">
                          {getD365ObjectMapping(selectedObject.name, objectMappings).notes}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Selection Toolbar */}
                  <div className="flex items-center gap-3 px-3 py-2 border-b bg-muted/30 shrink-0">
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={selectAllVisible}
                        className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors px-1.5 py-0.5 rounded hover:bg-muted"
                      >
                        <CheckSquare className="h-3.5 w-3.5" />
                        All
                      </button>
                      <span className="text-muted-foreground/30">|</span>
                      <button
                        onClick={selectNone}
                        className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors px-1.5 py-0.5 rounded hover:bg-muted"
                      >
                        <Square className="h-3.5 w-3.5" />
                        None
                      </button>
                    </div>
                    <div className="h-4 w-px bg-border" />
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showOnlyDeployable}
                        onChange={(e) => setShowOnlyDeployable(e.target.checked)}
                        className="h-3 w-3 rounded border-muted-foreground/40 accent-emerald-600"
                      />
                      <Filter className="h-3 w-3 text-muted-foreground" />
                      <span className="text-[11px] text-muted-foreground">Deployable only</span>
                    </label>
                    <div className="flex-1" />
                    <span className={cn(
                      "text-[11px] font-semibold tabular-nums",
                      selectedCount > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"
                    )}>
                      {selectedCount} of {selectedObject.fields.length} selected
                    </span>
                  </div>

                  {/* Field Mapping Table */}
                  <div className="flex-1 overflow-auto">
                    <table className="w-full text-sm">
                      <thead className="sticky top-0 bg-background z-10">
                        <tr className="border-b">
                          <th className="text-[10px] font-medium text-muted-foreground h-7 w-8 px-2 text-left"></th>
                          <th className="text-[10px] font-medium text-muted-foreground h-7 px-2 text-left">SF Field</th>
                          <th className="text-[10px] font-medium text-muted-foreground h-7 px-2 text-left w-[70px]">Type</th>
                          <th className="text-[10px] font-medium text-muted-foreground h-7 px-1 text-left">D365 Attribute</th>
                          <th className="text-[10px] font-medium text-muted-foreground h-7 px-2 text-left">D365 Type</th>
                        </tr>
                      </thead>
                      <tbody>
                        {displayFields.map((field) => {
                          const typeMapping = getD365FieldTypeMapping(field.type, fieldTypeMappings);
                          const deployable = isFieldDeployable(field);
                          const isSelected = selectedFields.has(field.name);
                          return (
                            <tr
                              key={field.name}
                              className={cn(
                                "border-b border-border/50 cursor-pointer transition-colors hover:bg-muted/30",
                                !isSelected && !deployable && "opacity-40",
                                isSelected && "bg-emerald-500/5"
                              )}
                              onClick={() => toggleField(field.name)}
                            >
                              <td className="py-1 px-2 w-8">
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => toggleField(field.name)}
                                  onClick={(e) => e.stopPropagation()}
                                  className="h-3.5 w-3.5 rounded accent-emerald-600 cursor-pointer"
                                />
                              </td>
                              <td className="py-1 px-2">
                                <span className="text-[11px] font-mono truncate block max-w-[130px]" title={field.name}>{field.name}</span>
                              </td>
                              <td className="py-1 px-2 w-[70px]">
                                <span className={cn(
                                  "text-[10px] font-mono px-1.5 py-0.5 rounded-sm",
                                  deployable ? "bg-muted text-muted-foreground" : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                                )}>{field.type}</span>
                              </td>
                              <td className="py-0.5 px-1" onClick={(e) => e.stopPropagation()}>
                                <input
                                  type="text"
                                  value={getEffectiveAttrName(field)}
                                  onChange={(e) => handleAttrNameChange(field.name, e.target.value)}
                                  className="w-full h-6 text-[11px] font-mono px-1.5 rounded border border-transparent bg-transparent text-emerald-600 dark:text-emerald-400 hover:border-border focus:border-emerald-500 focus:bg-background focus:outline-none transition-colors"
                                />
                              </td>
                              <td className="py-1 px-2">
                                <div className="flex items-center gap-1.5">
                                  <div
                                    className={cn(
                                      "h-1.5 w-1.5 rounded-full shrink-0",
                                      deployable ? "bg-emerald-500" : "bg-amber-500"
                                    )}
                                  />
                                  <span className={cn(
                                    "text-[10px] font-mono truncate",
                                    deployable ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"
                                  )} title={typeMapping.targetType}>
                                    {typeMapping.targetType}
                                  </span>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Deploy & Add to Plan Buttons */}
                  <div className="shrink-0 border-t bg-card/80 p-3 space-y-2">
                    <div className="flex items-center gap-2">
                      <Button
                        onClick={handleDeploy}
                        disabled={deploying || selectedCount === 0}
                        size="sm"
                        className="flex-1 gap-2 converter-btn-convert"
                      >
                        {deploying ? (
                          <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Deploying...</>
                        ) : (
                          <><Rocket className="h-3.5 w-3.5" /> Deploy {selectedCount} Field{selectedCount !== 1 ? 's' : ''}</>
                        )}
                      </Button>
                      <Button
                        onClick={() => openAddToPlan('schema')}
                        disabled={selectedCount === 0}
                        size="sm"
                        variant="outline"
                        className="gap-1.5"
                      >
                        <PackagePlus className="h-3.5 w-3.5" /> Add to Plan
                      </Button>
                    </div>
                    {!selectedObject.custom && (
                      <p className="text-[10px] text-muted-foreground text-center">
                        Standard entity — only custom fields will be deployed
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex-1 flex items-center justify-center">
                  <div className="text-center px-8">
                    <div className="relative mx-auto mb-6 h-20 w-20">
                      <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-blue-500/20 to-emerald-500/20 animate-pulse" />
                      <div className="absolute inset-2 rounded-xl bg-muted flex items-center justify-center">
                        <Database className="h-8 w-8 text-muted-foreground/40" />
                      </div>
                    </div>
                    <p className="text-sm text-muted-foreground font-medium">Select an object to view mapping</p>
                    <p className="text-xs text-muted-foreground/60 mt-1.5 max-w-[240px] mx-auto">
                      Choose a Salesforce object to see how its fields map to {targetCrm.label} attributes
                    </p>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* ─── Deploy Dialog ─── */}
      <Dialog open={deployDialogOpen} onOpenChange={setDeployDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Rocket className="h-5 w-5" />
              Deploy Schema to {targetCrm.label}
            </DialogTitle>
            <DialogDescription>
              {deploying
                ? `Deploying ${selectedObject?.label || 'entity'} schema...`
                : deployResult?.success
                  ? 'Deployment completed successfully'
                  : 'Deployment completed with errors'}
            </DialogDescription>
          </DialogHeader>

          {deploying ? (
            <div className="flex flex-col items-center py-8">
              <Loader2 className="h-8 w-8 animate-spin text-primary mb-4" />
              <p className="text-sm text-muted-foreground">Creating entity and attributes in Dataverse...</p>
            </div>
          ) : deployResult ? (
            <div className="space-y-4">
              {/* Summary */}
              <div className="grid grid-cols-3 gap-3">
                <div className="text-center p-3 rounded-lg bg-muted">
                  <p className="text-lg font-bold">{deployResult.entityCreated ? 1 : 0}</p>
                  <p className="text-[11px] text-muted-foreground">Entity Created</p>
                </div>
                <div className="text-center p-3 rounded-lg bg-emerald-500/10">
                  <p className="text-lg font-bold text-emerald-600">{deployResult.fieldsCreated}</p>
                  <p className="text-[11px] text-muted-foreground">Fields Created</p>
                </div>
                <div className="text-center p-3 rounded-lg bg-red-500/10">
                  <p className="text-lg font-bold text-red-600">{deployResult.fieldsErrored}</p>
                  <p className="text-[11px] text-muted-foreground">Fields Errored</p>
                </div>
              </div>

              {/* Errors */}
              {deployResult.errors.length > 0 && (
                <div className="p-3 rounded-lg bg-destructive/10 space-y-1">
                  {deployResult.errors.map((err, i) => (
                    <div key={i} className="flex items-start gap-2 text-xs">
                      <XCircle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-destructive" />
                      <span className="text-destructive">{err}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Per-field detail */}
              {deployResult.details.length > 0 && (
                <div className="max-h-48 overflow-auto rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-[11px] h-7">Field</TableHead>
                        <TableHead className="text-[11px] h-7">Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {deployResult.details.map((d, i) => (
                        <TableRow key={i}>
                          <TableCell className="py-1 px-3 text-xs font-mono">{d.field}</TableCell>
                          <TableCell className="py-1 px-3">
                            {d.status === 'created' ? (
                              <span className="flex items-center gap-1 text-xs text-emerald-600">
                                <CheckCircle2 className="h-3 w-3" /> Created
                              </span>
                            ) : (
                              <span className="flex items-center gap-1 text-xs text-red-600" title={d.error}>
                                <XCircle className="h-3 w-3" /> {d.error || 'Error'}
                              </span>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}

              <Button onClick={() => setDeployDialogOpen(false)} className="w-full" size="sm">
                Close
              </Button>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* ─── Add to Plan Dialog ─── */}
      <Dialog open={planDialogOpen} onOpenChange={setPlanDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <PackagePlus className="h-5 w-5 text-primary" />
              Add to Deployment Plan
            </DialogTitle>
            <DialogDescription>
              {planDialogMode === 'schema'
                ? `Add ${selectedObject?.name || 'schema'} (${selectedCount} field${selectedCount !== 1 ? 's' : ''}) to a deployment plan`
                : `Add ${selectedComponent?.name || 'code'} conversion to a deployment plan`}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* Existing Plans */}
            {existingPlans.length > 0 && !creatingNewPlan && (
              <div className="space-y-2">
                <Label>Select a draft plan</Label>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {existingPlans.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => setSelectedPlanId(p.id)}
                      className={cn(
                        'w-full flex items-center justify-between px-3 py-2 rounded-md text-sm border transition-colors text-left',
                        selectedPlanId === p.id
                          ? 'border-primary bg-primary/5 text-foreground'
                          : 'border-border hover:border-primary/50 text-muted-foreground'
                      )}
                    >
                      <span className="font-medium truncate">{p.name}</span>
                      <Badge variant="outline" className="text-[10px] shrink-0 ml-2">
                        {p.totalItems} item{p.totalItems !== 1 ? 's' : ''}
                      </Badge>
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => { setCreatingNewPlan(true); setSelectedPlanId(''); }}
                  className="flex items-center gap-1.5 text-xs text-primary hover:underline mt-1"
                >
                  <Plus className="h-3 w-3" /> Create new plan instead
                </button>
              </div>
            )}

            {/* Create New Plan */}
            {(existingPlans.length === 0 || creatingNewPlan) && (
              <div className="space-y-3">
                {creatingNewPlan && (
                  <button
                    onClick={() => setCreatingNewPlan(false)}
                    className="text-xs text-muted-foreground hover:text-foreground"
                  >
                    ← Back to existing plans
                  </button>
                )}
                <div className="space-y-2">
                  <Label htmlFor="new-plan-name">Plan Name</Label>
                  <Input
                    id="new-plan-name"
                    placeholder="e.g., Q1 Account Migration"
                    value={newPlanName}
                    onChange={(e) => setNewPlanName(e.target.value)}
                    autoFocus
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="new-plan-desc">Description (optional)</Label>
                  <Textarea
                    id="new-plan-desc"
                    placeholder="Describe what this deployment covers..."
                    rows={2}
                    value={newPlanDesc}
                    onChange={(e) => setNewPlanDesc(e.target.value)}
                  />
                </div>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setPlanDialogOpen(false)} disabled={addingToPlan}>
              Cancel
            </Button>
            <Button
              onClick={handleAddToPlan}
              disabled={addingToPlan || (!selectedPlanId && !newPlanName.trim())}
            >
              {addingToPlan ? (
                <><Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> Adding...</>
              ) : (
                <><PackagePlus className="mr-1.5 h-3.5 w-3.5" /> Add to Plan</>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
