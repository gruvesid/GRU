'use client';

import { useState, useEffect } from 'react';
import { Upload, File, Trash2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { useApi } from '@/hooks/useApi';
import { toast } from 'sonner';

const CATEGORIES = [
  { value: 'D365 Plugin Development', label: 'D365 Plugin Development' },
  { value: 'D365 Entity & Fields', label: 'D365 Entity & Fields' },
  { value: 'D365 SDK & API', label: 'D365 SDK & API' },
  { value: 'Power Automate', label: 'Power Automate' },
  { value: 'Migration Guides', label: 'Migration Guides' },
  { value: 'Code Examples', label: 'Code Examples' },
  { value: 'Salesforce Reference', label: 'Salesforce Reference' },
];

interface Document {
  id: string;
  name: string;
  category: string;
  chunkCount: number;
  status: string;
  createdAt: string;
}

export default function DocumentsPage() {
  const { apiFetch, isReady } = useApi();
  const [category, setCategory] = useState('');
  const [uploading, setUploading] = useState(false);
  const [documents, setDocuments] = useState<Document[]>([]);
  const [dragActive, setDragActive] = useState(false);

  async function fetchDocuments() {
    try {
      const data = await apiFetch('/api/admin/documents');
      setDocuments(data.documents || []);
    } catch (error) {
      console.error('Failed to fetch documents:', error);
    }
  }

  useEffect(() => {
    if (!isReady) return;
    fetchDocuments();
  }, [apiFetch, isReady]);

  const handleUpload = async (files: FileList) => {
    if (!category) {
      toast.error('Please select a category first');
      return;
    }

    setUploading(true);

    for (const file of Array.from(files)) {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('category', category);

      try {
        await apiFetch('/api/admin/documents/upload', {
          method: 'POST',
          body: formData,
          headers: {},  // Let browser set Content-Type for multipart
        } as any);
      } catch (error) {
        console.error('Upload error:', error);
        toast.error(`Failed to upload ${file.name}`);
      }
    }

    setUploading(false);
    fetchDocuments();
  };

  const handleDelete = async (docId: string) => {
    try {
      await apiFetch(`/api/admin/documents/${docId}`, { method: 'DELETE' });
      setDocuments((prev) => prev.filter((d) => d.id !== docId));
      toast.success('Document deleted');
    } catch (error) {
      console.error('Delete error:', error);
      toast.error('Failed to delete document');
    }
  };

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold mb-6">Knowledge Base Documents</h1>

      {/* Upload Section */}
      <Card className="mb-8">
        <CardHeader>
          <CardTitle>Upload Documents</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="mb-4">
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger>
                <SelectValue placeholder="Select category" />
              </SelectTrigger>
              <SelectContent>
                {CATEGORIES.map((cat) => (
                  <SelectItem key={cat.value} value={cat.value}>
                    {cat.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <label
            onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              if (e.dataTransfer.files) handleUpload(e.dataTransfer.files);
            }}
            className={`block border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors ${
              dragActive ? 'border-primary bg-primary/5' : 'border-muted-foreground/25'
            }`}
          >
            <input
              type="file"
              accept=".pdf"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) handleUpload(e.target.files);
              }}
            />
            <Upload className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
            <p className="text-lg mb-2">Drag & drop PDF files here</p>
            <p className="text-sm text-muted-foreground">or click to select files</p>
          </label>

          {uploading && (
            <div className="mt-4 flex items-center justify-center">
              <RefreshCw className="h-5 w-5 animate-spin mr-2" />
              Uploading and processing...
            </div>
          )}
        </CardContent>
      </Card>

      {/* Documents List */}
      <Card>
        <CardHeader>
          <CardTitle>Uploaded Documents ({documents.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {documents.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">No documents uploaded yet</p>
          ) : (
            <div className="space-y-2">
              {documents.map((doc) => (
                <div
                  key={doc.id}
                  className="flex items-center justify-between p-3 rounded-lg border"
                >
                  <div className="flex items-center gap-3">
                    <File className="h-5 w-5 text-red-500" />
                    <div>
                      <p className="font-medium">{doc.name}</p>
                      <p className="text-sm text-muted-foreground">
                        {doc.category} &middot; {doc.chunkCount} chunks
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={doc.status === 'completed' ? 'default' : 'secondary'}>
                      {doc.status}
                    </Badge>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDelete(doc.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
