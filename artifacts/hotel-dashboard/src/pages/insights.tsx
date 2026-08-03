import { useListInsights, useGenerateInsights, getListInsightsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Lightbulb, Sparkles, AlertCircle, Building2, Calendar } from "lucide-react";
import { format, subDays, startOfWeek } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import { formatTopic } from "@/lib/utils";

export default function Insights() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  // Default to the current week's Monday
  const currentWeekStart = format(startOfWeek(new Date(), { weekStartsOn: 1 }), "yyyy-MM-dd");
  const previousWeekStart = format(subDays(startOfWeek(new Date(), { weekStartsOn: 1 }), 7), "yyyy-MM-dd");
  
  const [selectedWeek, setSelectedWeek] = useState<string>(currentWeekStart);

  const { data: insights, isLoading } = useListInsights({
    weekStart: selectedWeek
  });

  const generateMutation = useGenerateInsights({
    mutation: {
      onSuccess: () => {
        toast({
          title: "Insights generated",
          description: "New AI summaries have been successfully created.",
        });
        queryClient.invalidateQueries({ queryKey: getListInsightsQueryKey() });
      },
      onError: (error) => {
        toast({
          variant: "destructive",
          title: "Generation failed",
          description: error.error || "An unexpected error occurred while generating insights.",
        });
      }
    }
  });

  const handleGenerate = () => {
    generateMutation.mutate({
      data: { weekStart: selectedWeek }
    });
  };

  const groupedInsights = insights?.reduce((acc, insight) => {
    const key = insight.propertyName || "Portfolio Overview";
    if (!acc[key]) acc[key] = [];
    acc[key].push(insight);
    return acc;
  }, {} as Record<string, typeof insights>);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-serif font-bold text-foreground flex items-center gap-2">
            <Sparkles className="w-8 h-8 text-primary" />
            AI Intelligence
          </h1>
          <p className="text-muted-foreground mt-1">Weekly synthesized operational summaries from review data.</p>
        </div>
        
        <div className="flex items-center gap-3">
          <select 
            className="h-10 px-3 py-2 rounded-md border border-input bg-background text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            value={selectedWeek}
            onChange={(e) => setSelectedWeek(e.target.value)}
          >
            <option value={currentWeekStart}>This Week ({currentWeekStart})</option>
            <option value={previousWeekStart}>Last Week ({previousWeekStart})</option>
          </select>
          
          <Button 
            onClick={handleGenerate} 
            disabled={generateMutation.isPending}
            className="shadow-sm"
          >
            {generateMutation.isPending ? (
              <span className="flex items-center gap-2">
                <span className="animate-spin w-4 h-4 border-2 border-primary-foreground border-t-transparent rounded-full" />
                Analyzing...
              </span>
            ) : (
              <span className="flex items-center gap-2">
                <Lightbulb className="w-4 h-4" />
                Generate Insights
              </span>
            )}
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-6">
          <Skeleton className="h-[200px] w-full rounded-xl" />
          <Skeleton className="h-[200px] w-full rounded-xl" />
        </div>
      ) : !insights || insights.length === 0 ? (
        <Card className="border-dashed border-2 bg-background/50">
          <CardContent className="p-12 flex flex-col items-center justify-center text-center">
            <div className="w-16 h-16 bg-muted rounded-full flex items-center justify-center mb-4">
              <Lightbulb className="w-8 h-8 text-muted-foreground" />
            </div>
            <h3 className="text-xl font-serif font-semibold mb-2">No insights for this week</h3>
            <p className="text-muted-foreground max-w-md mb-6">
              AI intelligence hasn't analyzed the reviews for the week starting {selectedWeek} yet.
            </p>
            <Button onClick={handleGenerate} disabled={generateMutation.isPending} variant="secondary">
              Analyze Week Data
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-8">
          {/* Render Portfolio Overview first if it exists */}
          {groupedInsights && groupedInsights["Portfolio Overview"] && (
            <div className="space-y-4">
              <h2 className="text-xl font-serif font-semibold flex items-center gap-2 border-b pb-2">
                <Building2 className="w-5 h-5 text-muted-foreground" />
                Portfolio Overview
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {groupedInsights["Portfolio Overview"].map(insight => (
                  <Card key={insight.id} className="bg-primary/5 border-primary/20">
                    <CardHeader className="pb-3">
                      <div className="flex justify-between items-start gap-4">
                        <CardTitle className="text-lg">Executive Summary</CardTitle>
                        {insight.topic && (
                          <Badge variant="outline" className="bg-background">
                            {formatTopic(insight.topic)}
                          </Badge>
                        )}
                      </div>
                    </CardHeader>
                    <CardContent>
                      <p className="text-foreground leading-relaxed">{insight.summaryText}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          )}

          {/* Render Individual Properties */}
          {Object.entries(groupedInsights || {})
            .filter(([key]) => key !== "Portfolio Overview")
            .map(([property, propInsights]) => (
              <div key={property} className="space-y-4">
                <h2 className="text-xl font-serif font-semibold flex items-center gap-2 border-b pb-2">
                  <Hotel className="w-5 h-5 text-primary" />
                  {property}
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {propInsights.map(insight => (
                    <Card key={insight.id} className="hover:shadow-md transition-shadow">
                      <CardHeader className="pb-3">
                        <div className="flex items-center gap-2 mb-2">
                          <AlertCircle className="w-4 h-4 text-accent" />
                          <Badge variant="secondary" className="font-medium">
                            {insight.topic ? formatTopic(insight.topic) : "General"}
                          </Badge>
                        </div>
                      </CardHeader>
                      <CardContent>
                        <p className="text-sm text-foreground/90 leading-relaxed">
                          {insight.summaryText}
                        </p>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
          ))}
        </div>
      )}
    </div>
  );
}

// Ensure Hotel icon is available here
import { Hotel } from "lucide-react";
