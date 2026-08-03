import { useState } from "react";
import { useListReviews, useListProperties } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn, formatRating, formatTopic } from "@/lib/utils";
import { Search, Star, Filter, Calendar, ChevronLeft, ChevronRight, MessageSquareOff } from "lucide-react";
import { format, parseISO } from "date-fns";

export default function Reviews() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [propertyId, setPropertyId] = useState<number | null>(null);
  const [topic, setTopic] = useState<string | null>(null);
  const [minRating, setMinRating] = useState<number | null>(null);

  // Simple debounce
  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearch(e.target.value);
    // In a real app, use useDebounce hook. Doing simple timeout here for fast typing
    setTimeout(() => setDebouncedSearch(e.target.value), 500);
  };

  const { data: properties } = useListProperties();
  
  const { data: reviewData, isLoading, isFetching } = useListReviews({
    page,
    pageSize: 10,
    search: debouncedSearch || null,
    propertyId,
    topic,
    minRating
  });

  const TOPICS = [
    "cleanliness", "check_in", "reception_staff", "noise", 
    "facilities", "location", "room_condition", "value_for_money"
  ];

  const getSentimentBadgeVariant = (sentiment: string) => {
    switch (sentiment.toLowerCase()) {
      case 'positive': return 'success';
      case 'negative': return 'destructive';
      case 'neutral': return 'neutral';
      default: return 'outline';
    }
  };

  return (
    <div className="space-y-6 flex flex-col h-[calc(100vh-100px)]">
      <div className="shrink-0">
        <h1 className="text-3xl font-serif font-bold text-foreground">Review Feed</h1>
        <p className="text-muted-foreground">Direct guest feedback mapped to operational topics.</p>
      </div>

      {/* Filters */}
      <div className="bg-card border border-border rounded-lg p-4 shrink-0 flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input 
            placeholder="Search reviews or guest names..." 
            value={search}
            onChange={handleSearchChange}
            className="pl-9 bg-background"
          />
        </div>
        
        <div className="flex flex-wrap gap-2 sm:gap-4 items-center">
          <select 
            className="h-10 px-3 py-2 rounded-md border border-input bg-background text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            value={propertyId || ""}
            onChange={(e) => {
              setPropertyId(e.target.value ? Number(e.target.value) : null);
              setPage(1);
            }}
          >
            <option value="">All Properties</option>
            {properties?.map(p => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>

          <select 
            className="h-10 px-3 py-2 rounded-md border border-input bg-background text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            value={topic || ""}
            onChange={(e) => {
              setTopic(e.target.value || null);
              setPage(1);
            }}
          >
            <option value="">All Topics</option>
            {TOPICS.map(t => (
              <option key={t} value={t}>{formatTopic(t)}</option>
            ))}
          </select>

          <select 
            className="h-10 px-3 py-2 rounded-md border border-input bg-background text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            value={minRating || ""}
            onChange={(e) => {
              setMinRating(e.target.value ? Number(e.target.value) : null);
              setPage(1);
            }}
          >
            <option value="">Any Rating</option>
            <option value="9">9+ Excellent</option>
            <option value="7">7+ Good</option>
            <option value="5">5+ Average</option>
            <option value="1">1-4 Poor (Requires action)</option>
          </select>
        </div>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto min-h-0 pr-2 space-y-4 pb-10">
        {isLoading ? (
          Array.from({ length: 3 }).map((_, i) => (
            <Card key={i}>
              <CardContent className="p-6 space-y-4">
                <div className="flex justify-between">
                  <Skeleton className="h-5 w-40" />
                  <Skeleton className="h-5 w-16" />
                </div>
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-5/6" />
                <div className="flex gap-2">
                  <Skeleton className="h-6 w-20" />
                  <Skeleton className="h-6 w-24" />
                </div>
              </CardContent>
            </Card>
          ))
        ) : reviewData?.data.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-muted-foreground bg-card border rounded-lg p-8">
            <MessageSquareOff className="w-12 h-12 mb-4 text-muted-foreground/50" />
            <h3 className="text-lg font-medium text-foreground">No reviews found</h3>
            <p className="text-sm mt-1 text-center">Try adjusting your filters to see more results.</p>
            {(search || propertyId || topic || minRating) && (
              <Button 
                variant="outline" 
                className="mt-4"
                onClick={() => {
                  setSearch("");
                  setDebouncedSearch("");
                  setPropertyId(null);
                  setTopic(null);
                  setMinRating(null);
                }}
              >
                Clear all filters
              </Button>
            )}
          </div>
        ) : (
          <>
            {reviewData?.data.map(review => (
              <Card key={review.id} className="hover:shadow-md transition-shadow">
                <CardContent className="p-6">
                  <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-4 mb-4">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <Badge variant="secondary" className="font-semibold text-primary rounded px-2">
                          {review.propertyName}
                        </Badge>
                        <span className="text-sm font-medium text-foreground">
                          {review.reviewerName || "Anonymous Guest"}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Calendar className="w-3 h-3" />
                        <span>{format(parseISO(review.reviewDate), "MMM d, yyyy")}</span>
                        <span className="mx-1">•</span>
                        <span>Source: {review.source}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 bg-muted px-3 py-1.5 rounded-md self-start shrink-0">
                      <Star className={cn("w-4 h-4", review.rating >= 8 ? "text-emerald-500 fill-emerald-500" : review.rating >= 5 ? "text-accent fill-accent" : "text-destructive fill-destructive")} />
                      <span className="font-bold font-serif">{formatRating(review.rating)}<span className="text-muted-foreground text-xs font-sans">/10</span></span>
                    </div>
                  </div>
                  
                  <p className="text-foreground leading-relaxed">
                    "{review.reviewText}"
                  </p>

                  {review.topics && review.topics.length > 0 && (
                    <div className="mt-5 flex flex-wrap gap-2 pt-4 border-t border-border/50">
                      {review.topics.map((t, idx) => (
                        <Badge 
                          key={idx} 
                          variant={getSentimentBadgeVariant(t.sentiment)}
                          className="flex items-center gap-1.5 px-2.5 py-1"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-current opacity-70"></span>
                          {formatTopic(t.topic)}
                        </Badge>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
            
            {/* Pagination */}
            {reviewData && reviewData.totalPages > 1 && (
              <div className="flex items-center justify-between py-4 border-t mt-6">
                <p className="text-sm text-muted-foreground">
                  Showing <span className="font-medium text-foreground">{(page - 1) * 10 + 1}</span> to <span className="font-medium text-foreground">{Math.min(page * 10, reviewData.total)}</span> of <span className="font-medium text-foreground">{reviewData.total}</span> reviews
                </p>
                <div className="flex items-center gap-2">
                  <Button 
                    variant="outline" 
                    size="sm" 
                    onClick={() => setPage(p => Math.max(1, p - 1))}
                    disabled={page === 1 || isFetching}
                  >
                    <ChevronLeft className="w-4 h-4 mr-1" /> Prev
                  </Button>
                  <Button 
                    variant="outline" 
                    size="sm" 
                    onClick={() => setPage(p => Math.min(reviewData.totalPages, p + 1))}
                    disabled={page === reviewData.totalPages || isFetching}
                  >
                    Next <ChevronRight className="w-4 h-4 ml-1" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
