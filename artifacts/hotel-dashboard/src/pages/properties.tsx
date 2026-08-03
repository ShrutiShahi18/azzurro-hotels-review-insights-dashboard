import { useGetAnalyticsOverview, useListScraperRuns, useTriggerScraperRun, getListScraperRunsQueryKey } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatRating } from "@/lib/utils";
import { Building2, MapPin, ExternalLink, TrendingUp, TrendingDown, RefreshCw, CheckCircle2, XCircle, Clock } from "lucide-react";
import { Link } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow, parseISO } from "date-fns";

export default function Properties() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  const { data: overview, isLoading } = useGetAnalyticsOverview();
  const { data: runs } = useListScraperRuns({ limit: 5 });
  
  const triggerScrapeMutation = useTriggerScraperRun({
    mutation: {
      onSuccess: (data) => {
        toast({
          title: "Scrape Started",
          description: data.message,
        });
        queryClient.invalidateQueries({ queryKey: getListScraperRunsQueryKey() });
      },
      onError: () => {
        toast({
          variant: "destructive",
          title: "Failed to start",
          description: "Could not trigger the review collection process.",
        });
      }
    }
  });

  const getStatusIcon = (status: string) => {
    switch(status) {
      case 'completed': return <CheckCircle2 className="w-4 h-4 text-emerald-500" />;
      case 'failed': return <XCircle className="w-4 h-4 text-destructive" />;
      case 'running': return <RefreshCw className="w-4 h-4 text-primary animate-spin" />;
      default: return <Clock className="w-4 h-4 text-muted-foreground" />;
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-serif font-bold text-foreground">Properties</h1>
          <p className="text-muted-foreground mt-1">Manage and compare performance across your hotel portfolio.</p>
        </div>
        <Button 
          onClick={() => triggerScrapeMutation.mutate({ data: {} })}
          disabled={triggerScrapeMutation.isPending}
          className="gap-2"
        >
          <RefreshCw className={`w-4 h-4 ${triggerScrapeMutation.isPending ? 'animate-spin' : ''}`} />
          Run Global Review Scrape
        </Button>
      </div>

      {/* Property Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {isLoading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <Card key={i} className="h-64">
              <CardHeader>
                <Skeleton className="h-6 w-1/2" />
                <Skeleton className="h-4 w-1/3" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-20 w-full" />
              </CardContent>
            </Card>
          ))
        ) : (
          overview?.propertyBreakdown.map((property) => (
            <Card key={property.propertyId} className="flex flex-col h-full hover:border-primary/30 transition-colors">
              <CardHeader className="pb-4 border-b">
                <div className="flex justify-between items-start gap-4">
                  <div>
                    <CardTitle className="text-xl font-serif flex items-center gap-2">
                      <Building2 className="w-5 h-5 text-primary" />
                      {property.propertyName}
                    </CardTitle>
                    <CardDescription className="flex items-center gap-1 mt-1 text-sm">
                      <MapPin className="w-3 h-3" />
                      Sydney, Australia
                    </CardDescription>
                  </div>
                  <div className="flex flex-col items-end">
                    <div className="bg-primary/10 text-primary font-bold px-3 py-1.5 rounded text-lg border border-primary/20">
                      {formatRating(property.avgRating)}
                    </div>
                    {property.trend !== null && (
                      <div className={`flex items-center gap-1 text-xs mt-2 font-medium ${property.trend > 0 ? 'text-emerald-600' : property.trend < 0 ? 'text-destructive' : 'text-muted-foreground'}`}>
                        {property.trend > 0 ? <TrendingUp className="w-3 h-3" /> : property.trend < 0 ? <TrendingDown className="w-3 h-3" /> : null}
                        {property.trend > 0 ? '+' : ''}{property.trend.toFixed(1)} vs last week
                      </div>
                    )}
                  </div>
                </div>
              </CardHeader>
              
              <CardContent className="flex-1 pt-6">
                <div className="grid grid-cols-2 gap-6">
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-muted-foreground">Total Reviews</p>
                    <p className="text-2xl font-semibold">{property.totalReviews.toLocaleString()}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-muted-foreground">Collected This Week</p>
                    <p className="text-2xl font-semibold">{property.thisWeekReviews}</p>
                  </div>
                </div>
              </CardContent>
              
              <CardFooter className="pt-0 pb-6 px-6 gap-3">
                <Link href={`/reviews?propertyId=${property.propertyId}`} className="flex-1">
                  <Button variant="outline" className="w-full">View Feed</Button>
                </Link>
                <Button 
                  variant="secondary" 
                  size="icon" 
                  title="Trigger scrape for this property"
                  onClick={() => triggerScrapeMutation.mutate({ data: { propertyId: property.propertyId } })}
                  disabled={triggerScrapeMutation.isPending}
                >
                  <RefreshCw className={`w-4 h-4 ${triggerScrapeMutation.isPending ? 'animate-spin' : ''}`} />
                </Button>
              </CardFooter>
            </Card>
          ))
        )}
      </div>

      {/* Recent Scraper Activity */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Recent Intelligence Collection</CardTitle>
          <CardDescription>History of automated review scraping runs</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="divide-y border rounded-md">
            {runs?.map((run) => (
              <div key={run.id} className="flex items-center justify-between p-4 bg-card hover:bg-muted/30 transition-colors">
                <div className="flex items-center gap-4">
                  {getStatusIcon(run.status)}
                  <div>
                    <p className="text-sm font-medium">{run.propertyName}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatDistanceToNow(parseISO(run.startedAt), { addSuffix: true })}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <Badge variant={run.status === 'completed' ? 'success' : run.status === 'failed' ? 'destructive' : 'secondary'}>
                    {run.status}
                  </Badge>
                  {run.status === 'completed' && (
                    <p className="text-xs text-muted-foreground mt-1">
                      {run.reviewsCollected} reviews found
                    </p>
                  )}
                </div>
              </div>
            ))}
            {(!runs || runs.length === 0) && (
              <div className="p-8 text-center text-muted-foreground text-sm">
                No recent collection activity found.
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
