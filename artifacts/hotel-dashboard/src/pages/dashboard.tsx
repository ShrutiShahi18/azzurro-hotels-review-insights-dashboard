import { useGetAnalyticsOverview, useGetAnalyticsTrends, useGetAnalyticsSentiment, useGetAnalyticsTopics } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { TrendingUp, TrendingDown, Minus, Star, MessageSquare } from "lucide-react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, BarChart, Bar, Legend, Cell } from "recharts";
import { formatRating, formatTopic } from "@/lib/utils";

// Theme colors from CSS
const CHART_COLORS = {
  blue: "hsl(var(--chart-1))",
  gold: "hsl(var(--chart-2))",
  green: "hsl(var(--chart-3))",
  pink: "hsl(var(--chart-4))",
  purple: "hsl(var(--chart-5))",
  neutral: "hsl(var(--muted-foreground))"
};

export default function Dashboard() {
  const { data: overview, isLoading: isOverviewLoading } = useGetAnalyticsOverview();
  const { data: trends, isLoading: isTrendsLoading } = useGetAnalyticsTrends({ weeks: 8 });
  const { data: sentiment, isLoading: isSentimentLoading } = useGetAnalyticsSentiment({ weeks: 8 });
  const { data: topics, isLoading: isTopicsLoading } = useGetAnalyticsTopics();

  const renderTrendIcon = (change: number | null) => {
    if (!change) return <Minus className="w-4 h-4 text-muted-foreground" />;
    if (change > 0) return <TrendingUp className="w-4 h-4 text-emerald-500" />;
    return <TrendingDown className="w-4 h-4 text-destructive" />;
  };

  const renderTrendText = (change: number | null, thisWeekReviews: number) => {
    if (thisWeekReviews === 0) return "4-week rolling avg — no reviews yet this week";
    if (!change) return "No change vs last week";
    const sign = change > 0 ? "+" : "";
    return `${sign}${change.toFixed(2)} vs last week`;
  };

  const ratingLabel = (overview?.thisWeekReviews ?? 0) === 0
    ? "Portfolio Avg Rating (4-wk)"
    : "Portfolio Avg Rating (this week)";

  // Transform trend data for recharts
  const trendChartData = trends?.map(week => {
    const dataPoint: any = { weekStart: week.weekStart.split('-').slice(1).join('/') };
    week.data.forEach(p => {
      dataPoint[p.propertyName] = p.avgRating;
    });
    return dataPoint;
  }) || [];

  // Extract property names for lines
  const propertyNames = trends && trends.length > 0 
    ? trends[0].data.map(p => p.propertyName) 
    : [];
  
  const colors = [CHART_COLORS.blue, CHART_COLORS.gold, CHART_COLORS.pink, CHART_COLORS.purple];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-serif font-bold text-foreground">Overview</h1>
        <p className="text-muted-foreground">Portfolio-wide performance and review intelligence.</p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="font-medium">{ratingLabel}</CardDescription>
            <CardTitle className="text-4xl font-serif flex items-center gap-2">
              {isOverviewLoading ? <Skeleton className="h-10 w-24" /> : formatRating(overview?.currentWeekAvg)}
              <Star className="w-6 h-6 text-accent fill-accent" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isOverviewLoading ? (
              <Skeleton className="h-5 w-32" />
            ) : (
              <div className="flex items-center gap-2 text-sm">
                {renderTrendIcon(overview?.weekOverWeekChange ?? null)}
                <span className={overview?.weekOverWeekChange && overview.weekOverWeekChange > 0 ? "text-emerald-600 font-medium" : overview?.weekOverWeekChange && overview.weekOverWeekChange < 0 ? "text-destructive font-medium" : "text-muted-foreground"}>
                  {renderTrendText(overview?.weekOverWeekChange ?? null, overview?.thisWeekReviews ?? 0)}
                </span>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="font-medium">Total Reviews</CardDescription>
            <CardTitle className="text-4xl font-serif">
              {isOverviewLoading ? <Skeleton className="h-10 w-24" /> : overview?.totalReviews.toLocaleString()}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isOverviewLoading ? (
              <Skeleton className="h-5 w-32" />
            ) : (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <MessageSquare className="w-4 h-4" />
                <span>Across 4 properties</span>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="font-medium">Reviews This Week</CardDescription>
            <CardTitle className="text-4xl font-serif">
              {isOverviewLoading ? <Skeleton className="h-10 w-24" /> : overview?.thisWeekReviews.toLocaleString()}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isOverviewLoading ? (
              <Skeleton className="h-5 w-32" />
            ) : (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <span>Gathered by intelligence engine</span>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Rating Trends Chart */}
        <Card className="col-span-1 lg:col-span-2">
          <CardHeader>
            <CardTitle>8-Week Rating Trends</CardTitle>
            <CardDescription>Average rating by property</CardDescription>
          </CardHeader>
          <CardContent className="h-[350px]">
            {isTrendsLoading ? (
              <Skeleton className="h-full w-full" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendChartData} margin={{ top: 5, right: 20, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                  <XAxis dataKey="weekStart" tick={{ fontSize: 12 }} tickLine={false} axisLine={false} />
                  <YAxis domain={[1, 10]} tick={{ fontSize: 12 }} tickLine={false} axisLine={false} />
                  <RechartsTooltip 
                    contentStyle={{ borderRadius: '8px', border: '1px solid hsl(var(--border))', backgroundColor: 'hsl(var(--card))', color: 'hsl(var(--foreground))' }}
                  />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
                  {propertyNames.map((name, i) => (
                    <Line 
                      key={name} 
                      type="monotone" 
                      dataKey={name} 
                      stroke={colors[i % colors.length]} 
                      strokeWidth={3}
                      dot={{ r: 4, strokeWidth: 2 }}
                      activeDot={{ r: 6 }}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Sentiment Chart */}
        <Card>
          <CardHeader>
            <CardTitle>Review Sentiment</CardTitle>
            <CardDescription>Positive vs negative breakdown</CardDescription>
          </CardHeader>
          <CardContent className="h-[300px]">
            {isSentimentLoading ? (
              <Skeleton className="h-full w-full" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sentiment?.map(s => ({ ...s, weekStart: s.weekStart.split('-').slice(1).join('/') }))} margin={{ top: 5, right: 0, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                  <XAxis dataKey="weekStart" tick={{ fontSize: 12 }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fontSize: 12 }} tickLine={false} axisLine={false} />
                  <RechartsTooltip 
                    cursor={{ fill: 'hsl(var(--muted))', opacity: 0.4 }}
                    contentStyle={{ borderRadius: '8px', border: '1px solid hsl(var(--border))', backgroundColor: 'hsl(var(--card))', color: 'hsl(var(--foreground))' }}
                  />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
                  <Bar dataKey="positive" name="Positive" stackId="a" fill={CHART_COLORS.green} radius={[0, 0, 4, 4]} />
                  <Bar dataKey="neutral" name="Neutral" stackId="a" fill={CHART_COLORS.neutral} />
                  <Bar dataKey="negative" name="Negative" stackId="a" fill={CHART_COLORS.pink} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Topics Breakdown */}
        <Card>
          <CardHeader>
            <CardTitle>Top Operational Topics</CardTitle>
            <CardDescription>Mentions across recent reviews</CardDescription>
          </CardHeader>
          <CardContent className="h-[300px]">
            {isTopicsLoading ? (
              <Skeleton className="h-full w-full" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart 
                  data={topics?.slice(0, 6).map(t => ({ ...t, formattedTopic: formatTopic(t.topic) }))} 
                  layout="vertical" 
                  margin={{ top: 5, right: 20, left: 10, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="hsl(var(--border))" />
                  <XAxis type="number" tick={{ fontSize: 12 }} tickLine={false} axisLine={false} />
                  <YAxis dataKey="formattedTopic" type="category" tick={{ fontSize: 12 }} width={100} tickLine={false} axisLine={false} />
                  <RechartsTooltip 
                    cursor={{ fill: 'hsl(var(--muted))', opacity: 0.4 }}
                    contentStyle={{ borderRadius: '8px', border: '1px solid hsl(var(--border))', backgroundColor: 'hsl(var(--card))', color: 'hsl(var(--foreground))' }}
                  />
                  <Bar dataKey="total" name="Mentions" radius={[0, 4, 4, 0]}>
                    {topics?.slice(0, 6).map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={CHART_COLORS.blue} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
