// Small CPU renderer for the studio illustration. Input is a stream of triangles
// from render.py. The studio backdrop is analytic, so it never enters the GLB.
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <thread>
#include <vector>

using std::min;
using std::max;
constexpr float pi = 3.14159265f;
struct V {
    float x, y, z;
    float operator[](int i) const { return i==0 ? x : (i==1 ? y : z); }
    V operator+(V b) const { return {x+b.x, y+b.y, z+b.z}; }
    V operator-(V b) const { return {x-b.x, y-b.y, z-b.z}; }
    V operator*(V b) const { return {x*b.x, y*b.y, z*b.z}; }
    V operator*(float a) const { return {x*a, y*a, z*a}; }
};
V cross(V a, V b) { return {a.y*b.z-a.z*b.y, a.z*b.x-a.x*b.z, a.x*b.y-a.y*b.x}; }
float dot(V a,V b) { return a.x*b.x+a.y*b.y+a.z*b.z; }
V unit(V v) { return v*(1.f/std::sqrt(max(1e-25f, dot(v,v)))); }
V lower(V a,V b) { return {min(a.x,b.x),min(a.y,b.y),min(a.z,b.z)}; }
V upper(V a,V b) { return {max(a.x,b.x),max(a.y,b.y),max(a.z,b.z)}; }
float sat(float x) { return std::clamp(x,0.f,1.f); }
float rnd(uint32_t& s) {
    s^=s<<13;
    s^=s>>17;
    s^=s<<5;
    return (s>>8)*(1.f/16777216.f);
}

struct Triangle {
    V p,e,f,na,nb,nc,color;
    float finish;
    V mid() const { return p+(e+f)*(1.f/3.f); }
};
struct Node {
    V lo={1e6,1e6,1e6}, hi={-1e6,-1e6,-1e6};
    int first=0, count=0, left=0, right=0;
};
std::vector<Triangle> tris;
std::vector<Node> nodes;

int tree(int first,int end) {
    Node n;
    int id=int(nodes.size());
    nodes.push_back(n);
    V a=n.lo, b=n.hi;
    for(int j=first;j<end;j++){
        const auto& t=tris[j];
        n.lo=lower(n.lo,lower(t.p,lower(t.p+t.e,t.p+t.f)));
        n.hi=upper(n.hi,upper(t.p,upper(t.p+t.e,t.p+t.f)));
        a=lower(a,t.mid());
        b=upper(b,t.mid());
    }
    if(end-first<=6) {
        n.first=first;
        n.count=end-first;
    } else {
        V d=b-a;
        int k=d.x>d.y ? 0 : 1;
        if(d.z>d[k]) k=2;
        int mid=(first+end)/2;
        std::nth_element(tris.begin()+first,tris.begin()+mid,tris.begin()+end,
            [k](const Triangle& lhs,const Triangle& rhs){return lhs.mid()[k]<rhs.mid()[k];});
        n.left=tree(first,mid);
        n.right=tree(mid,end);
    }
    nodes[id]=n;
    return id;
}

struct Hit {
    float dist,u=0,v=0;
    int id=-1;
};
Hit cast(V p,V d,float limit,bool shadow=false) {
    Hit hit{limit};
    V inv={1.f/d.x,1.f/d.y,1.f/d.z};
    int stack[64]={0}, length=1;
    while(length) {
        const Node& n=nodes[stack[--length]];
        V a=(n.lo-p)*inv, b=(n.hi-p)*inv;
        V en=lower(a,b), ex=upper(a,b);
        if(max(max(en.x,en.y),max(en.z,0.f))>min(min(ex.x,ex.y),min(ex.z,hit.dist))) continue;
        if(!n.count) {
            stack[length++]=n.left;
            stack[length++]=n.right;
            continue;
        }
        for(int j=n.first;j<n.first+n.count;j++) {
            const Triangle& t=tris[j];
            if(shadow && t.finish==2) continue;
            V h=cross(d,t.f);
            float det=dot(t.e,h);
            if(std::abs(det)<1e-11f) continue;
            float r=1/det;
            V s=p-t.p;
            float u=r*dot(s,h);
            if(u<0 || u>1) continue;
            V q=cross(s,t.e);
            float v=r*dot(d,q);
            if(v<0 || u+v>1) continue;
            float dist=r*dot(t.f,q);
            if(dist>0.00005f && dist<hit.dist) {
                hit={dist,u,v,j};
                if(shadow) return hit;
            }
        }
    }
    return hit;
}

V studio(V start,V dir,float u,float phi,float j,float k) {
    Hit h=cast(start,dir,60);
    V up{0,0,1};
    V paper{.915f,.879f,.817f};
    if(h.id<0) {
        V p=start+dir*((-.22f-start.z)/dir.z);
        V v=unit({-.9f+.85f*j,.45f+.85f*k,1.35f});
        Hit shade=cast(p,v,5);
        if(shade.id<0) return paper;
        return paper*(1.f-.36f/(1.f+3.f*shade.dist));
    }
    const Triangle& t=tris[h.id];
    V p=start+dir*h.dist;
    V n=unit(t.na*(1-h.u-h.v)+t.nb*h.u+t.nc*h.v);
    if(dot(n,dir)>0) n=n*(-1.f);
    if(t.finish==2) return t.color*(.99f+.14f*sat(p.z-.8f));
    V tangent=unit(cross(n,std::abs(n.z)<.94f ? up : V{1,0,0}));
    V hemi=(tangent*std::cos(phi)+cross(n,tangent)*std::sin(phi))*std::sqrt(u)+n*std::sqrt(1-u);
    V from=p+n*.00028f;
    Hit ao=cast(from,hemi,2.7f);
    float visible=ao.id<0 ? 1.f : 1.f-.86f/(1.f+.98f*ao.dist);
    V bounce=ao.id<0 ? V{} : tris[ao.id].color*(.24f/(1.f+ao.dist));
    V light=V{.93f,.96f,1.f}*((.73f+.21f*n.z)*visible)+bounce;
    light=light+V{1.f,.96f,.91f}*(max(0.f,dot(n,V{.49f,-.7f,.48f}))*visible*.29f);
    V sun=unit({-1.f+.046f*j,.43f+.046f*k,.89f});
    float diffuse=dot(n,sun);
    if(diffuse>0 && cast(from,sun,18,true).id<0)
        light=light+V{1.f,.87f,.67f}*(1.88f*diffuse);
    V color=t.color;
    if(t.finish==1) {
        float a=std::abs(n.z)>.5f ? p.y : p.z;
        float b=p.x+.43f*p.y;
        float w=std::sin(351*a+3*std::sin(b*3+a*18)+std::sin(22*a+5*b));
        color=color*(.997f+.055f*w+.03f*std::sin(a*640+b*4+w*3));
    }
    return color*light;
}

uint8_t encode(float x) {
    // Shoulder for light plaster and sunlit oak.
    if(x>.72f) x=.72f+.28f*(1-std::exp(-3.58f*(x-.72f)));
    return uint8_t(255*sat(1.055f*std::pow(max(x,0.f),1.f/2.4f)-.055f)+.5f);
}
int main(int argc,char** argv) {
    if(argc!=6) return 1;
    int w=std::atoi(argv[1]), h=std::atoi(argv[2]), spp=std::atoi(argv[3]);
    float scale=std::atof(argv[4]), angle=std::atof(argv[5]);
    V center;
    if(std::fread(&center,sizeof(V),1,stdin)!=1) return 2;
    Triangle t;
    while(std::fread(&t,sizeof(t),1,stdin)==1) {
        t.e=t.e-t.p;
        t.f=t.f-t.p;
        tris.push_back(t);
    }
    if(tris.empty()) return 3;
    tree(0,int(tris.size()));
    V dir=unit({-std::sin(angle),std::cos(angle),-.64f});
    V right=unit(cross(dir,V{0,0,1})), top=cross(right,dir);
    std::vector<uint8_t> pixels(w*h*3);
    std::atomic<int> line(0);
    auto worker=[&](){
        while(true) {
            int y=line++;
            if(y>=h) return;
            for(int x=0;x<w;x++) {
                uint32_t seed=unsigned(1+x+y*w)*2654435761u;
                V col={};
                auto angle0=rnd(seed)*2*pi;
                for(int s=0;s<spp;s++) {
                    float a=(x+rnd(seed)-.5f*w)*scale/w;
                    float b=(.5f*h-y-rnd(seed))*scale/w;
                    V p=center+right*a+top*b-dir*15.f;
                    float r=std::sqrt(rnd(seed)), theta=rnd(seed)*2*pi;
                    col=col+studio(p,dir,(s+rnd(seed))/spp,angle0+s*2.3999632f,
                                   r*std::cos(theta),r*std::sin(theta));
                }
                for(int c=0;c<3;c++) pixels[(y*w+x)*3+c]=encode(col[c]/spp);
            }
        }
    };
    std::vector<std::thread> pool;
    for(unsigned i=0;i<max(1u,std::thread::hardware_concurrency());i++) pool.emplace_back(worker);
    for(auto& th:pool) th.join();
    return std::fwrite(pixels.data(),1,pixels.size(),stdout)==pixels.size() ? 0 : 4;
}
