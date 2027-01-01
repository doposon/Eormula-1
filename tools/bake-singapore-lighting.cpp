// Rasterize textured triangles in the same sun space as the WebGL receivers.
#include <algorithm>
#include <cmath>
#include <cstdint>
extern "C" void raster(uint8_t* map, const float* triangles, int count,
                        double sx, double sz, const uint8_t* alpha, int w, int h) {
    constexpr int width=2048, height=2048;
    for (int t=0;t<count;++t) {
        const float* p=triangles+15*t;
        double x[3],y[3];
        for(int i=0;i<3;i++) {
            const float* v=p+5*i;
            x[i]=(v[0]+(v[2]+44.)*sx-64.)+width*.5-.5;
            y[i]=(v[1]+(v[2]+44.)*sz-160.)+height*.5-.5;
        }
        double ax=x[1]-x[0], ay=y[1]-y[0], bx=x[2]-x[0], by=y[2]-y[0];
        double det=ax*by-ay*bx;
        if(std::abs(det)<1e-8) continue;
        int left=std::max(0,(int)std::ceil(std::min({x[0],x[1],x[2]})));
        int right=std::min(width-1,(int)std::floor(std::max({x[0],x[1],x[2]})));
        int top=std::max(0,(int)std::ceil(std::min({y[0],y[1],y[2]})));
        int bottom=std::min(height-1,(int)std::floor(std::max({y[0],y[1],y[2]})));
        for(int j=top;j<=bottom;j++) for(int i=left;i<=right;i++) {
            double u=((i-x[0])*by-(j-y[0])*bx)/det, v=(ax*(j-y[0])-ay*(i-x[0]))/det;
            double a=1-u-v;
            if(std::min({a,u,v}) < 0) continue;
            if(w) {
                double s=a*p[3]+u*p[8]+v*p[13], r=a*p[4]+u*p[9]+v*p[14];
                if(alpha[int((r-std::floor(r))*h)*w+int((s-std::floor(s))*w)]<100) continue;
            }
            int value=std::clamp((int)std::lround((-32.-a*p[2]-u*p[7]-v*p[12])*2.5),0,255);
            auto& pixel=map[j*width+i];
            pixel=std::max(pixel,(uint8_t)value);
        }
    }
}
